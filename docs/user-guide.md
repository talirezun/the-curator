# User Guide — The Curator

**The Curator — the multi-harness context engine.** *Your brain. Your team's brain. Your agents' brain.*
No technical background is required. New here? ▶ [Watch the 2-minute product video](https://youtu.be/1QUIppY80x8).

---

## Start here: The Curator in five minutes

**Your brain → your team's brain → your agents' brain.** The Curator compiles what you read into a wiki that
compounds with every source, lets a team build one wiki together, and gives every AI agent you work with (Claude Code,
Codex, Antigravity, OpenCode, the Claude app, Cursor…) the same project context on every computer. All three are plain
markdown in one folder on your computer and in your own private GitHub repository, with no service in between. Use any
of them on its own.

```mermaid
flowchart LR
    S["What you read<br/>PDF · Markdown · text"] -->|"an AI compiles it"| YB
    T["Your team"] <-->|"Shared Brain"| TB
    subgraph K["One knowledge folder · plain markdown"]
        YB["Your brain<br/>a wiki per domain"]
        TB["Team's brain<br/>a shared wiki"]
        AB["Agents' brain<br/>brief · foundations<br/>handoffs · Tasks"]
    end
    AG["Your agents on any computer"] <-->|"MCP server"| K
    K <-->|"Backup"| G[("Your private GitHub repository")]
```

**Three brains, one knowledge folder** (the rail: Home · Your brain · Team's brain · Agents' brain):

| | What it holds | Read |
|---|---|---|
| **Your brain** | A wiki per subject (a **domain**) built from what you read; ask it questions, see each answer's pages on the **Map**, keep it clean with **Health** | [§8 Add a source](#8-add-a-source) · [§9 Ask](#9-ask-your-brain) · [the Map](#the-map-beside-ask-map) |
| **Team's brain** | The same, written with a team, one opted-in domain at a time (a **Shared Brain**) | [§15b](#15b-shared-brain) |
| **Agents' brain** | Per **project**: the **brief** (your standing instructions), **foundations** (reference documents), **handoffs** (where the work stands) and, if you orchestrate, **Tasks** | [§13b](#13b-working-state--carrying-context-between-sessions) · [§13f](#13f-orchestrate-a-project-several-agents-one-plan) |

### I want to ... → go here

| I want to ... | Go here |
|---|---|
| install The Curator | [§3 Installation](#3-installation) |
| try it with two of my AI agents, today | [Quick start](multi-harness-guide.md#quick-start) |
| let several AI agents work on one project | [One computer](multi-harness-guide.md#situation-1-several-agent-harnesses-on-one-computer) |
| let one agent plan and the others build | [Let one agent plan](multi-harness-guide.md#let-one-agent-plan-orchestrate) |
| go on when the plan of one AI has reached its limit | [When a plan reaches its limit](multi-harness-guide.md#when-a-plan-reaches-its-limit) |
| work on two or three computers | [Several computers](multi-harness-guide.md#situation-2-one-person-two-or-three-computers) |
| work on a project with other people | [A Team project](multi-harness-guide.md#situation-3-several-people-a-team-project) |
| know what to say to my agent | [Words to copy](multi-harness-guide.md#what-to-say-to-your-agent) |
| connect an agent harness, or repair its connection | [§5b Connect an agent harness](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do) |
| turn what I read into a wiki | [§8 Add a source](#8-add-a-source), after [§4 an API key](#4-get-your-api-key-gemini-claude-or-openrouter) |
| ask my wiki a question | [§9 Ask](#9-ask-your-brain) · [the Map](#the-map-beside-ask-map) |
| see my wiki as a graph | [§12 Obsidian](#12-see-your-knowledge-graph-in-obsidian) |
| repair links and duplicate pages | [§17 Health](#17-wiki-health) |
| build one wiki with a group | [Shared Brain guide](shared-brain-user-guide.md) |
| keep everything safe on GitHub | [§15 Backup](#15-backup-across-computers) |
| ask my brain from my phone, or from claude.ai or chatgpt.com | [§15c Claude & ChatGPT](#15c-your-brain-on-your-phone-claude--chatgpt) |
| know what it costs | [§19 Cost](#19-api-keys-cost--free-tier) |
| solve a problem | [Agents, computers, teams](multi-harness-guide.md#when-something-is-wrong) · [everything else](#18-troubleshooting) |

---

## Table of contents

[**Start here: The Curator in five minutes**](#start-here-the-curator-in-five-minutes). The chapters keep their numbers; they are grouped by path.

**GET IT RUNNING — everyone**

1. [What is this app?](#1-what-is-this-app) · 1b. [Who this is for](#1b-who-this-is-for) · 1c. [Nothing here is locked to one AI, one tool, or one company](#1c-nothing-here-is-locked-to-one-ai-one-tool-or-one-company)
2. [What you need before you start](#2-what-you-need-before-you-start)
3. [Installation](#3-installation) · 3b. [The Mac app and the browser install](#3b-the-mac-app-and-the-browser-install)
4. [Get your API key (Gemini, Claude or OpenRouter)](#4-get-your-api-key-gemini-claude-or-openrouter)
5. [First run — the Setup panel](#5-first-run--the-setup-panel)
   5c. [**Step by step: what is new in v4.20.0**](#5c-step-by-step-what-is-new-in-v4200) (the wide Setup, GitHub tokens, Backup, the Tasks page, reviews, projects, Team projects)
   5d. [**Step by step: what is new in v4.21.0**](#5d-step-by-step-what-is-new-in-v4210) (your brain on your phone, Claude Code in the terminal, Home's map, the Agent harnesses tab, the action chip, Settings)
6. [Starting and quitting](#6-starting-and-quitting) · 6b. [The menu bar icon (Mac app)](#6b-the-menu-bar-icon-mac-app)
7. [Finding your way around](#7-finding-your-way-around) · 7b. [The three places](#7b-the-three-places--ask-knowledge-context) · 7c. [Simple and Pro](#7c-simple-and-pro) · 7d. [Home and Team's brain](#7d-home-and-teams-brain)

**PATH 1 — I read, write and research**

8. [Add a source](#8-add-a-source)
9. [Ask your brain](#9-ask-your-brain)
10. [Manage your domains](#10-manage-your-domains)
11. [Read a wiki page](#11-read-a-wiki-page)
12. [See your knowledge graph in Obsidian](#12-see-your-knowledge-graph-in-obsidian)
13. [Three ways to talk to your knowledge (Ask · Obsidian · MCP)](#13-three-ways-to-talk-to-your-knowledge-ask--obsidian--mcp)
15c. [**Your brain on your phone (Claude & ChatGPT)**](#15c-your-brain-on-your-phone-claude--chatgpt): Claude and ChatGPT on your phone and the web read your brain
17. [Wiki health](#17-wiki-health)

**PATH 2 — I work with a team**

15b. [Shared Brain](#15b-shared-brain), then the [Shared Brain guide](shared-brain-user-guide.md)

**PATH 3 — I build with several AI agents or computers**

> *A project is a notebook your agents share: they read it when they start, and write in it when
> they stop.* The screen is **Agents' brain** — [what it shows, tab by tab](#project-context--what-the-screen-shows).

**Start here: [One project, several AI agents](multi-harness-guide.md)**, then, when you need the details:

5b. [Connect an agent harness: what it needs, and what you do](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do) — the one chapter on connecting
13b. [Working state — carrying context between sessions](#13b-working-state--carrying-context-between-sessions)
13c. [Making capture real — the command, the hooks and the meter](#13c-making-capture-real--the-command-the-hooks-and-the-meter)
13e. [What the Agent harnesses tab shows](#13e-connecting-an-agent-harness-in-the-app)
13d, 13f, 13g. [One project, several AI agents](multi-harness-guide.md): several agents, several computers, several people (a guide of its own)
15. [Backup across computers](#15-backup-across-computers) — and [the fast lane](#the-fast-lane-keep-your-computers-in-step-v4180)

**REFERENCE**

14. [Daily workflow](#14-daily-workflow)
16. [Settings](#16-settings) · 16b. [Choosing your AI model](#16b-choosing-your-ai-model)
18. [Troubleshooting](#18-troubleshooting)
19. [API keys, cost & free tier (read this before serious use)](#19-api-keys-cost--free-tier)
20. [Install with a coding agent (Claude Code, Cursor, Augment, Cline)](#20-install-with-a-coding-agent)
21. [Further reading](#21-further-reading)

---

## 1. What is this app?

**The Curator is the context engine.** It builds and keeps the context your work runs on — what you have read, where the work stands, and the documents a project is built against — as plain markdown files on your own computer, and carries all three across sessions, computers, agent harnesses and models. The short version, with a picture, is [Start here](#start-here-the-curator-in-five-minutes).

For your own brain, you feed it documents — articles, PDFs, notes — and it:

- Automatically **atomizes** them into three network components: *Entities* (people, tools, companies), *Concepts* (ideas, techniques, frameworks), and *Summaries* (source narratives that connect them)
- Builds a **compounding wiki** of interlinked pages — unlike RAG systems that re-derive knowledge on every query, The Curator writes persistent pages that grow richer with every source you add
- Lets you have a **multi-turn AI conversation** with your brain, with cited answers and conversations that are saved and travel with your back up
- Produces a **visual knowledge graph** you can explore in Obsidian, with auto-colored pages by type

The big idea: instead of one giant notebook where everything gets lost, you have **separate, focused wikis per topic** (e.g. AI/Tech, Business, Personal Growth). Each one compounds with every source you add. You are the curator; the AI is the diligent librarian.

### The three kinds of context it carries

Everything The Curator holds for you is one of three kinds. They look alike — all markdown, all inside your domain folder — and they behave completely differently when something is written to them.

| Kind | What it holds | How it changes | Example |
|---|---|---|---|
| **Compounded knowledge** — the wiki | Entities, concepts and summaries, cross-linked into a graph | **Accumulates** — a new source updates existing pages instead of duplicating them | A page per person, tool and idea across everything you have read |
| **Volatile state** — the brief, the handoff, the journal | Where a piece of work stands, per project | **Supersedes** — each save replaces the last, because a resolved blocker must not come back | Where you stopped, what you decided, what to do next |
| **Foundations** — foundations, new in v3.59.0 | Architecture, decisions, conventions, roadmap — verbatim | **Replaced whole** — copied byte-for-byte from a repository, or written by an agent you asked | The document an agent should not start work without |

**Knowledge accumulates, state supersedes, a foundation is replaced whole and read verbatim.** That is the sentence to carry into everything below. Put something durable into working state and the next save removes it, and nothing warns you — from the store's point of view, overwriting is correct.

All three back up together and are open to an agent in one call — `get_project_context` hands back the brief, the latest handoff and the project's foundations in a single response, so a cold session never needs a second round trip just to see where things stand.

The three kinds are *what* is carried. The three layers below are *who reads it*.

### The three layers, and the one rule that separates them

The same material, grouped by who it is for: **your brain → your team's brain → your agents' brain.** One domain — one folder — holds all three, so they share one back up, one backup, one editor and one bridge to your agents.

```mermaid
flowchart TD
    D[A DOMAIN<br/>one folder · one topic]

    D --> L1[1 · YOUR BRAIN<br/>wiki/<br/>entities · concepts · summaries]
    D --> L2[2 · YOUR TEAM'S BRAIN<br/>a shared wiki, mirrored in<br/>read-only · opt-in]
    D --> L3[3 · YOUR AGENTS' BRAIN<br/>state/<br/>what you are working on<br/>· plus the project's foundations]

    L1 --> A1[ACCUMULATES<br/>a new source makes an existing<br/>page richer, never a duplicate]
    L2 --> A2[ACCUMULATES<br/>together, from a group]
    L3 --> A3[SUPERSEDES<br/>each save REPLACES the last,<br/>so a solved problem<br/>cannot come back]
```

**Why the third one is different.** Knowledge is additive: everything you learn about a topic is worth keeping. Working state is not — "blocked on the login bug" stops being true the moment you fix it, and a store that merely *added* the fix would leave the stale blocker sitting there beside it. So each save of your working state replaces the one before it. Knowledge grows; state is current or it is worthless.

Layer 3 also holds the third kind of context, a project's **foundations** — its architecture, its firm decisions, its conventions. Those are not volatile and are not merged either: each one is replaced whole and read verbatim, so an agent gets the document rather than a paraphrase of it. → [§13b, Foundations](#foundations--the-files-that-travel-with-a-project).

The middle layer is off unless you turn it on, and only the domains you explicitly opt in ever leave your computer.

### A day with the Curator

Nothing below is required on day one. It is the shape of a full day once all three kinds of context are in place.

1. **Morning — you add something.** A PDF you were sent lands in **Add**. The model reads it once and writes a summary page plus entity and concept pages, linking them into what is already there. A person mentioned in it already had a page, so that page got deeper rather than a second copy. *(→ [§8](#8-add-a-source))*
2. **Midday — you ask.** In **Ask** you ask how this connects to something you read months ago. The answer is built from your own pages and cites them, and you can open any page it names. If the answer is worth keeping, **Save to wiki** turns the thread into pages of its own. *(→ [§9](#9-ask-your-brain))*
3. **Afternoon — an agent picks up a build, cold.** You open a new session in whatever tool you are using and say *"resume Lumina."* One call hands the agent your brief, the last handoff — where the work stopped, what is settled, what was already ruled out — and the project's foundations, which it has either never read or has not read since they changed. It starts from your architecture rather than from a guess at it. *(→ [§13b](#13b-working-state--carrying-context-between-sessions))*
4. **Evening — it writes down where it got to.** The agent saves the handoff before it stops; the save overwrites, so what you get back tomorrow is current rather than a pile. On a Mac, the optional **menu bar icon** tells you it landed without opening the app. *(→ [§6b](#6b-the-menu-bar-icon-mac-app))*
5. **Whenever you like — it all travels.** One **Backup** click pushes the wiki, the conversations and the state to your own private GitHub repository, and pulls them down on the other computer. *(→ [§15](#15-backup-across-computers))*

Step 3 is the one that used to be impossible. Working state and the wiki already travelled; a project's foundations lived only inside a code checkout, so an agent on another computer — or in another agent harness, or simply started in the wrong folder — could not see them at all.

<a id="two-ways-in"></a><a id="where-to-go-deep"></a>
### Where to start

Pick a path in [Start here](#start-here-the-curator-in-five-minutes): knowledge, a team, or several agents and computers. They are not separate products and none is a mode you switch into; they write the same markdown. The whole product in one document, including what it deliberately does not do, is the [Product Overview](product-overview.md).

> 📖 **For the long-form story** of why a brain matters and how the parts of The Curator fit together philosophically, read **[Knowledge Immortality — Building a Second Brain with The Curator](../research/articles/knowledge-immortality-second-brain.md)**. It's a 15-minute essay covering the Karpathy spark, what markdown gives you, every section of the app in plain language, and the case for *compounding* knowledge. Recommended before you start adding.

---

## 1b. Who this is for

The Curator is domain-agnostic. Here are the main profiles who benefit from it:

**Content Creators (Writers, Podcasters, YouTubers)**
You consume hundreds of articles, books, and podcasts, but face a blank page when it's time to create. Add all your research — the Curator builds a content assembly line. The graph shows which themes you naturally gravitate toward; clicking an entity shows every source you've read about it.

**Researchers & Academics**
Batch-upload 20+ PDFs on a topic. The Curator extracts all distinct methodologies and authors. Use the graph's visual "Idea Collisions" to identify gaps in the literature — intersections between concepts that no existing paper has yet addressed. The Ask synthesises findings across all papers with source citations.

**Executives & Strategists**
Upload reports, competitor analyses, and meeting transcripts. Build an intelligence layer where the most-referenced pages grow largest, giving you a visual heat map of your knowledge. Query for synthesised strategic answers that bypass recency bias.

**Software Architects & Development Teams**
Add architecture decision records, API specs, and post-mortems. New team members can ask *"Why did we choose X over Y?"* and get an answer cited directly from a document written years ago. The Curator becomes a conversational Senior Engineer that never leaves. The documents a build is *governed* by — rather than merely informed by — go in a project's [foundations](#foundations--the-files-that-travel-with-a-project) instead, where they are kept verbatim and handed to an agent at the start of every session.

**Medical & Scientific Researchers**
Drop in clinical trial PDFs and papers. The graph reveals hidden intersections — a compound used in one domain showing efficacy in another study — by visually bridging entity pages across your entire literature corpus.

**Entrepreneurs & Startup Founders**
Feed it customer interview transcripts, investor updates, and market research. Query for synthesised strategic answers grounded entirely in your own collected intelligence, not generic AI output.

**Personal Growth & Self-Analysis**
Add journal entries, book highlights, and podcast notes. Query recurring patterns across months of writing. The Curator provides the objectivity of a third party on your own thinking.

### Brains that hold numbers and technical knowledge *(v3.98.0)*

A brain earns its value over years, and it has to hold more than ideas from articles: how a company evolved from one year to the next, what was charged, what was agreed, how a product is built. Since v3.98.0 a source full of figures, code names or tables keeps them, exactly as written, in a **Key Facts** section ([what add keeps](#what-add-keeps-from-a-document-full-of-numbers-or-technical-detail)).

| Brain | What you add | What you can ask later |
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
| Work across several computers | Backup is your own private GitHub repository. No account with us, and nothing of yours passes through us. |
| Move a coding session to a different tool | Working state is plain markdown and JSONL, designed for exactly that move. |
| Start a session on a computer that has never checked the repository out | A project's foundations travel with it as foundations, so they are readable without a checkout. |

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
| An AI provider API key | Powers add, Ask, and AI-assisted Health | [Google Gemini](https://aistudio.google.com/app/apikey) (free tier exists, paid is very cheap) **or** [Anthropic Claude](https://console.anthropic.com/) (paid only) |
| Obsidian (optional) | Visualises the knowledge graph | Free at [obsidian.md](https://obsidian.md) |
| Node.js (the current LTS recommended, 18 is the minimum) | Runtime that powers the local server | **Not needed for the Mac app** — it ships with its own. For the browser install: auto-installed on Mac by the one-line installer, and **on Windows by the one-line installer too** (it keeps its own private copy). On Linux install it yourself from [nodejs.org](https://nodejs.org) |
| git | Downloads the app and applies updates | **Not needed for the Mac app.** Installed for you by the Mac one-line installer and — privately, as its own copy — by the Windows one-line installer. On Linux install it yourself ([git-scm.com](https://git-scm.com) or your package manager) |

### Two ways to run it — and they are the same program

There is a **Mac app**, a **Windows app** and the original **browser install**. They are not separate products and not a fork: one codebase, one release, several shells. Each app is a window wrapped around the identical server the browser install runs, so **every screen in this guide looks the same in all of them**. The Windows app follows the Mac app's column below; where it differs, [windows-app.md](windows-app.md) says so.

Exactly four things genuinely differ — how it launches, how it updates, where its data lives, and how it starts the MCP server. Each is called out where it comes up, and there is a summary in [§3b](#3b-the-mac-app-and-the-browser-install).

| | **The Mac app** | **The Windows app** | **The browser install** |
|---|---|---|---|
| What you get | A download you open and drag to Applications | A setup program you download and open | A folder on your disk running a local server |
| Platforms | macOS only | Windows 10 and 11, 64-bit (x64) | macOS, Windows, Linux |
| Node.js and git | Bundled Node.js; git from macOS | Both bundled — nothing to install | Installed for you on Mac and Windows by the one-line installers; on Linux you install them |
| Where the UI appears | Its own window, with its own title bar | Its own window | A tab at `http://localhost:3333` |
| Updating | **The app installs its own updates** from **Settings**, or the **The Curator → Check for Updates…** menu — which since v3.41.0 opens its own small progress window | **The app installs its own updates** from **Settings**, or **Help → Check for Updates…** | Applied in place from **Settings**, or `git pull` (on Windows: also the one-line installer again) |
| Your data lives in | `~/Library/Application Support/The Curator/` | `%LOCALAPPDATA%\TheCurator\App` | Your install folder (default `~/the-curator/`) |
| Status today | **Preview.** No Apple identity yet, so macOS asks you to allow it once — on the **first** install only | **New.** Not code-signed yet, so Windows shows "Windows protected your PC" once — **More info → Run anyway** ([every screen](windows-app.md#the-install-screen-by-screen)) | Mature, fully supported, and **not** being retired |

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

> There is no Linux *app*: on Linux The Curator is a local server you open in your browser. The Mac installer builds a `.app` Dock launcher; the Windows one-line installer makes two shortcuts, **The Curator** and **Stop The Curator**. The Curator's *core* (Express + Node) is fully cross-platform. The **Choose folder** picker in Settings › Knowledge folder opens on macOS, on Windows (Windows' own folder dialog, in the app and in the browser install) and on Linux (with `zenity`, `kdialog` or `yad`); wherever it cannot open, paste the folder's path instead, or set `DOMAINS_PATH`. **Setup › Connect your AI agent** connects an agent harness on macOS, Windows and Linux where the harness exists ([§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)). Everything else — add, Ask, wiki, MCP, back up, Health — works identically on every platform.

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

Download the file for your Mac in the table above.

1. Open the downloaded file and drag **The Curator** onto **Applications**.
2. Open **The Curator** from Applications. macOS stops it the first time: click **Done**, not **Move to Trash**.
3. **System Settings → Privacy & Security**, scroll to **Security**, click **Open Anyway**. Click **Open Anyway** again, then type your Mac password.

Some people have to do steps 2 and 3 twice. Your Mac asks because the app is not signed with a paid Apple certificate yet, and only at the first
install: updates inside the app do not ask again. Every screen, and what to do when one looks different:
**[First start, screen by screen](mac-app.md#first-start-screen-by-screen)**.

The links always download the newest version (from version 4.1.0 on; every version is on the
[Releases page](https://github.com/talirezun/the-curator/releases)). The Intel version comes from the same automated build but **has never been run on an
Intel Mac by us**; if something is odd there, please [tell us](https://github.com/talirezun/the-curator/issues).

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

When it finishes, the app opens automatically in your browser. A **Setup** panel opens on the right on first launch and lists what is left to do. It never blocks anything — see [§5](#5-first-run--the-setup-panel).

> ⚠️ **Pin The Curator to your Dock manually.** The installer puts **The Curator.app** inside `~/the-curator/` but does **not** add it to your Dock automatically. Open Finder → `~/the-curator/` → drag **The Curator** icon down into your Dock. From now on, one click launches everything.

> You only need to run the install command **once**. After that, click The Curator in your Dock to launch the app.

### Windows: the Windows app (recommended)

A normal Windows program in its own window. It carries its own runtime **and its own git**, so Backup works with nothing else installed. The full guide is **[windows-app.md](windows-app.md)**; this is the short version.

| Step | What you do |
|---|---|
| 1. Download | **[Download The Curator for Windows](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe)** (64-bit Windows 10 or 11). The link always gives the newest version (from version 4.1.0 on). If your browser holds the file back, keep it. In Edge: point at the file in the list of downloads, **...** → **Keep** → **Show more** → **Keep anyway** |
| 2. Allow it | Open the file. On the blue **Windows protected your PC** screen click **More info**, then **Run anyway**. Windows asks because the app is not signed with a paid certificate yet, and only at the first install. Other browsers, or **no Run anyway** button: [the install, screen by screen](windows-app.md#the-install-screen-by-screen) |
| 3. Install | **Welcome → Next**, wait, then **Finish** with **Run The Curator** ticked. No administrator prompt, no folder to choose |
| 4. Use it | The app opens and its [Setup panel](#5-first-run--the-setup-panel) takes over |

| | Where |
|---|---|
| The program | `%LOCALAPPDATA%\Programs\The Curator` (replaced by updates) |
| Your notes, keys and settings | `%LOCALAPPDATA%\TheCurator\App` (never touched by an update or an uninstall) |
| Updates | **Settings → General → Software update → Check for updates**, or **Help → Check for Updates…**: it downloads, checks, installs and reopens ([details](windows-app.md#updating)) |
| Tray icon | Optional, in **Settings → General → Tray icon** ([details](windows-app.md#the-tray-icon)) |
| Claude Desktop | One click: **Setup → Connect your AI agent → Connect the Claude app** (see [§5](#5-first-run--the-setup-panel)) ([details](windows-app.md#connecting-your-agent-harnesses-on-windows)) |
| Uninstall | **Settings → Apps → Installed apps → The Curator → Uninstall**; your data stays ([details](windows-app.md#uninstalling)) |

Already using the one-line installer? Both can be installed at once; [windows-app.md § Switching from the browser install](windows-app.md#switching-from-the-browser-install) shows how to open your existing notes in the app.

### Windows: one-line installer

In a hurry, or handing this to students? The one-page handout is [Install The Curator on Windows](install-windows.md).

For people on their own Windows 10 or 11 PC. You copy **one command**, paste it into PowerShell, press Enter, and wait a few minutes. The app opens in your browser and its own [Setup panel](#5-first-run--the-setup-panel) takes over. You do not need to install Node.js or git first, and you do not need administrator rights.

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

When it finishes, the **Setup** panel opens in the browser. From here, follow [§4 (API key)](#4-get-your-api-key-gemini-claude-or-openrouter) and [§5](#5-first-run--the-setup-panel).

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
| Double-click **Stop The Curator** | The app stops. Do this when you want it fully off — and **not in the middle of adding a source**, because stopping loses the rest of a document you have already paid to have read |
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

**Connecting Claude Desktop.** Once the app is running: **Setup → Connect your AI agent** (choose the Claude app, then **Connect**) writes The Curator's entry into Claude Desktop's settings file (new on Windows in v3.86.0, labelled "New on Windows — tell us if it works"). Quit Claude Desktop fully first (system tray → Quit); the app will not write the file while it runs. Details, and what every refusal means, are in [§13](#13-three-ways-to-talk-to-your-knowledge-ask--obsidian--mcp). For other agent harnesses on Windows, use the setup prompt or copy the entry from the same screen and paste it in yourself.

**Windows security messages you might meet**

The installer is a PowerShell command, not a downloaded `.exe` file, so you should **not** see the blue "Windows protected your PC" (SmartScreen) screen. Two things can still appear:

| You see | What it means | What to do |
|---|---|---|
| A Windows Security / Defender notice while it installs, or the install is slower than expected | Defender is scanning the many small files being unpacked. This is normal and only slows things down | Wait. Do not close the window |
| Your antivirus (Defender or another product) **blocks or removes** a file such as `node.exe` | Some security products, especially on work or school PCs, distrust unfamiliar programs that start in the background | Run the one-line command again. If it happens again, ask your IT department, or [tell us](https://github.com/talirezun/the-curator/issues). Do not turn the antivirus off |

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

Open **http://localhost:3333** in your browser. The Setup panel will guide you through the rest. To stop the server, press **Ctrl + C** in that terminal.

**Linux specifics**

- Set `CURATOR_NO_OPEN=1` to stop the server trying to open a browser for you (it still binds to `localhost:3333`; just open it manually).
- Set `DOMAINS_PATH=/path/to/your/knowledge` if you want your wiki folder somewhere other than `~/the-curator/domains`. The folder picker works on macOS and, since v3.87.1, on Windows (Windows' own folder dialog); on Linux (since v3.89.1) it uses `zenity`, `kdialog` or `yad` if one is installed, and if it cannot open you can paste the folder's full path into the field that appears, and the env var works on every OS. If you've also set a folder in **Settings › Knowledge folder**, that value takes priority over `DOMAINS_PATH`, and the My Curator MCP now resolves it the same way. (If you use the MCP, press **Install for me** again after changing the brain folder — Settings → MCP server → Agent harnesses — so Claude Desktop picks up the new location too; the old setup wizard was retired in v3.85.0. See [mcp-user-guide.md](mcp-user-guide.md).)
- Updating the app on Linux: stop the server, run `git pull && npm install` from the `the-curator` directory, then start it again. (On Windows with the one-line installer, press Update in Settings or run the one-line command again.) See [§16 → Version and updates](#version-and-updates) for how updating works on macOS, where it is a button in Settings.

> For the Mac Dock app (double-click to launch, no Terminal needed), see **[docs/mac-app.md](mac-app.md)**.

---

## 3b. The Mac app and the browser install

Both are supported, both are current, and **neither is a legacy path**. This section
is the map: what the two shells share, the four things that genuinely differ, and — if
you already have a wiki — what happens to it.

### What you are actually running, either way

The Curator is a **local server**. Everything you see is a web page served from your
own computer. The Mac app puts that page in its own window; the browser install puts it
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
Backup, Shared Brain, Health, working state — is identical, because it is
the same code.

| | The Mac app | The browser install |
|---|---|---|
| **1 · How it launches** | Open it from Applications or the Dock. It opens **its own window**; no browser tab is opened, and the address it uses is chosen fresh each launch rather than being a fixed `localhost:3333`. | The Dock launcher (or `node src/server.js`) starts the server and opens your browser at `http://localhost:3333`. |
| **2 · How it updates** | **Settings → General → Check for updates → Download and install.** The app fetches a new copy of itself, checks it, swaps it in and restarts — with no Gatekeeper prompt. The git-based update does not apply and refuses. See [§16 → Version and updates](#version-and-updates). | **Settings → General → Check for updates** replaces the source in place (`git` + `npm install`), then restarts. |
| **3 · Where its data lives** | `~/Library/Application Support/The Curator/` — settings, back up configuration, and the default `domains/` folder. | Your install folder, default `~/the-curator/`. |
| **4 · How the MCP server starts** | Through a small launcher the app writes for itself on every start. Because of that, **moving your knowledge folder no longer makes the Claude Desktop entry go stale.** | Through a direct command naming your Node binary, the MCP server script, and your knowledge folder path — so moving that folder *does* make it stale: the harness then shows **Update available** or **Needs you**, and **Fix in Setup** fixes it. |

Two things that follow from #3 and are worth knowing:

- **The two installs do not share anything.** They have separate settings, separate API
  keys and separate back up configuration. They only meet if you deliberately point them at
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
    D --> E["Setup › Connect your AI agent<br/>set up your agents"]
    E --> F["Everything back:<br/>same pages, same graph, same history"]
    A -.->|"never copied, never converted,<br/>never moved"| F
```

Three steps, all of which are buttons that **already exist**. There is no import, no
conversion and no database rebuild, because there is no database — pointing the app at
the folder *is* the migration.

**Where the button is.** Step one has two entrances and you will meet whichever you
reach first. In **Your brain**, while there is no domain yet, the *"No domains here yet"* card
carries **Use existing folder** (and **Get it from GitHub**, if Backup already holds your brain). In
**Settings › Knowledge folder** the same thing is called **Choose folder**. They do the
same job.

> ⚠️ **The one mistake worth naming in advance: pick the folder that CONTAINS your
> domains, not a domain.** Full explanation, and what an empty list actually means,
> in [§16 → Knowledge folder](#knowledge-folder--where-your-domains-live).

| ✅ Comes across untouched | ⚠️ You redo once | ❌ Does not happen |
|---|---|---|
| Every wiki page, entity, concept and summary | Paste your API key again | Nothing is copied to a new location |
| All your domains | Reconnect Backup, if you use it | Nothing is converted to another format |
| Conversation history and conversations | Press **Fix in Setup** on its row (or open **Setup › Connect your AI agent**), if you use it | No file is deleted or rewritten |
| Working state (agent handoffs) | | Your browser install is not modified or removed |
| Your Obsidian vault and graph colours | | |

> **On Windows it is the same three steps in the Windows app.** The browser install's folder is
> `%USERPROFILE%\the-curator\domains`; double-click **Stop The Curator** first, so only one of them
> writes to it. Reconnecting Backup to the same repository carries on with the browser install's back up
> history rather than starting a second one. The whole walk-through:
> [windows-app.md § Switching from the browser install](windows-app.md#switching-from-the-browser-install).

**There is no automatic first-launch import, deliberately.** The app does not go looking
for an existing install; it starts empty and waits for you to point it somewhere. So on
first launch you will see an empty app with no domains — that is the expected state, not
a fault, and the fix is the first step above.

**Why credentials do not come across, deliberately.** Copying API keys and back up tokens
automatically would mean new code that reads three secret files from one place and
writes them to another — code that runs exactly once per user, is very hard to test in
the shapes that matter, and fails in the direction where a secret ends up somewhere
nobody intended. Re-pasting a key takes about thirty seconds and uses a screen you have
already used. That trade was made on purpose, and it is
[D11](desktop-app-decisions.md#d11--credentials-do-not-migrate).

**Why the Claude Desktop entry has to be updated.** The Claude Desktop entry names the MCP server by an
absolute path, and the app's bridge is somewhere different from your checkout's. Open
**Setup**; the agent's row reads **Needs you**, and **Fix in Setup** walks you through it, and
**Connect it for me** rewrites just that entry. See
[mcp-user-guide.md](mcp-user-guide.md).

> **The honest reassurance, and it is a structural one rather than a promise:**
> The Curator has no lock-in to break. Your knowledge is markdown in a folder you
> chose, backed up to a GitHub repository you own. If you dislike the app, the browser
> install still opens the same folder — and it remains the only option on Windows and
> Linux.

Every decision behind the Mac app — with its reasoning, its evidence, and a status
saying whether code exists for it yet — is recorded in
[desktop-app-decisions.md](desktop-app-decisions.md).

---

## 4. Get your API key (Gemini, Claude or OpenRouter)

The app uses an AI provider to read your documents and power Ask. You need an API key from one of three providers:

| Provider | Free tier? | Notes |
|---|---|---|
| **Google Gemini** | Yes, with strict daily quotas | The app's default, and the easiest start. |
| **Anthropic Claude** | No, paid only | With **Haiku 5.5** the cheapest way to add sources, and it kept the most facts in our test. |
| **OpenRouter** | Some models are free, with a daily request cap | One key for models of many companies. Read [§16b → OpenRouter](#openrouter--one-key-two-lanes-and-a-model-list-you-refresh) first. |


> ⚠️ **About "free":** the Gemini free tier is enough to *try* the app and add a few articles, not for serious use. A batch of 5 to 10 PDFs can hit its limits and stop with `429 RESOURCE_EXHAUSTED`. For real use, turn on billing in Google AI Studio; what it costs is in [§19](#19-api-keys-cost--free-tier).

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

**Saving a second key does NOT change which AI builds your knowledge.** Connecting a provider connects it, and nothing else. The **first** key you connect becomes the one that builds — there is nothing else it could be — but after that, the model that runs **add, Health and Compile** only changes when **you change it**, under *What builds your knowledge*. So you can paste an OpenRouter key to try a model in Ask and your next add is still built by exactly what built the last one.

> **Changed in v3.45.0.** Until then The Curator used *last-saved-wins*: every key you saved silently took over the build lane, so pasting a key to try one thing moved your adds — and your bill — onto a different vendor's model without asking. That was the single most surprising behaviour in the whole provider screen. Connecting a key now saves the key; choosing a build model is what moves the lane.

Two things make this easy to stay on top of:

- **The model shown under *What builds your knowledge* is always the truth** about what runs your next add, including which provider it belongs to.
- **To change it**, pick a different model there. You never need to re-paste or delete a key to switch provider.

**If you disconnect the provider that was building**, the lane has to go somewhere, so it moves to the **cheapest model you have connected that we have actually measured** — and the app tells you where it went. Nothing silently stops working, and nothing silently gets more expensive than it needs to be.

**Ask is a separate lane and is unaffected.** Ask sends its own per-message model, so switching your active provider does not change what answers your messages — and picking an OpenRouter model in the Ask composer does not change what builds your knowledge. See [§16 → Connect a provider](#1--connect-a-provider) and [§16b](#openrouter--one-key-two-lanes-and-a-model-list-you-refresh).

---

## 5. First run — the Setup panel

This chapter is the **Setup** chapter. The heading keeps its old name because the app links to it. Setup is where an **agent harness, a project's folder and its instruction files, skills and Backup** are set up: the pages show state and, where something needs you, offer one door, **Fix in Setup**. A few controls still happen on their own page in this release, and Setup guides you there: the API key (Settings › AI model & keys), a new domain (Your brain), starting, joining or inviting to a Shared Brain (Team's brain), and the rest of a Shared Brain. Every GitHub token is in [Setup › GitHub access](#github-access). What an agent harness needs and what you do about it is the next chapter, [§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do).

### Your brain is empty: three ways to begin

On a computer with no domain yet, **Your brain** shows three choices. They are equal: take the one that is true for you.

| You see | Take it when | What happens |
|---|---|---|
| **Start a new brain** · **New domain** | This is your first brain | You name a domain, pick a template, and add your first source |
| **My brain is in a folder on this computer** · **Use existing folder** | You copied the folder here, or another copy of The Curator on this computer uses it | The app reads that folder where it is. Nothing is copied, moved or converted |
| **My brain is on GitHub** · **Get it from GitHub** | You back it up from another computer | Setup downloads it here, step by step (below) |

**Get your brain from GitHub, step by step** (v4.21.1). It only downloads: connecting sends nothing and changes nothing on GitHub.

1. On your other computer, open **Backup** and press **Back up now**, so GitHub has the newest copy.
2. On this computer, do not create a domain first. Open **Your brain** and press **Get it from GitHub**. Setup opens at **Add this computer**, step 1, **Backup**.
3. Paste the address of the same repository your other computer backs up to.
4. Press **Create the token on GitHub**, pick that repository there, press **Generate token**, copy the token and paste it into **GitHub token**. Each computer has its own token.
5. Press **Connect Backup**. Your domains appear in **Your brain** at once.
6. If Setup asks *Keep your computers in step automatically?*, **Not now** sends nothing; **Keep them in step** sends handoffs and Tasks from then on.
7. Go on with steps 2 and 3 of Setup: connect your agent harnesses here, and set each project's folder.

If the folder on this computer already holds other files, Setup stops first and names them. **Merge — keep both** keeps them, and also sends them to GitHub; **Cancel** changes nothing. After that, this computer sends its changes only when you press **Back up now** (or switch on automatic backup).

### What Setup is

> **v4.17.1 — Setup and Home, simpler.** Setup's head now reads **"Setup · N left"**: the things Setup can fix on this computer — an agent to connect, a project's agent instructions, Curator skills, and changes to commit (plus any required step a new install has not done yet). Health reviews never count, a project with no folder on this computer is a quiet **Folder not set** line, and an agent Setup cannot connect by itself here (it does not know where that agent keeps its settings) is a quiet **Not connected** line with its steps. The same number is on the rail's Setup entry and equals Home's rows that open Setup.
>
> - **Two levels, one doer.** Setup opens on ONE card — the next thing to do — with ONE button (**Connect…** for an agent, **Update…** for instructions or skills). Below it, **Projects** and **Agents** are one line each; a line only opens its card. Opened from a line, or from a Home row's **Fix in Setup**, you are on that item's own card with a **Back** button. Nothing is deeper than that.
> - **The card shows what changes, in place.** **Connect…** or **Update…** opens the card itself: one sentence per file or part that changes (Pro adds where each one is), one line about the copy kept and Undo, and ONE button, **Connect** or **Update**, that writes. **Let my agent do it** is one quiet link in the same card: it copies one prompt for your agent harness, which shows you the preview first. Pressed, the card becomes one outcome line with its **Undo**, and the next card appears.
> - **Agent instructions: one project first, then the rest together.** The first instructions card is one project of yours, so you see the new short section once. After it, ONE card covers every other project (*"The same update as cedar-notes, for both at once"*); projects shared with your team are asked on that card, **Leave it as it is** by default. Words you added inside the older section are kept, after the short section, and the card shows them before you press.
> - **An agent that didn't confirm the connection** (rare): its card says what was tried, that The Curator took its change back out so nothing was left behind, and has ONE button, **Copy what happened**, for you to send us. It is never retried by **Fix everything**.
> - **An agent Setup cannot connect by itself here** (rare; since v4.17.1 Antigravity on Windows is connected like the others): its card says why, then three numbered steps and **Copy the entry**. It is never counted, and the card turns ✓ by itself when the agent first asks The Curator something.
> - **Fix everything on this computer…** (shown when one press covers two or more things) previews every change together; one press does them; one **Undo** puts them all back. A project shared with your team (its repository's GitHub owner differs from your Backup repository's; with no Backup, or a repository with no remote, the project counts as yours) is never in it: its card asks you, and **Leave it as it is** settles it for good on this computer. The Curator keeps that choice itself, in its own folder on this computer (never in your knowledge folder, never backed up), so another browser or a fresh browser profile does not ask again.
> - **A project's card says what each file holds.** When a project's agents don't know about The Curator yet, the card names each instruction file: *"CLAUDE.md has no Curator section · AGENTS.md has an earlier one"*.
> - **Home waits for Setup's first reading.** Right after launch, Home's rows that open Setup appear once Setup has read this computer, so a row never shows and then changes or disappears.
> - **A drawer closes before Setup opens.** A **Fix in Setup** door inside a page's drawer closes the drawer first, so Setup is never opened behind it.
> - **Connected · entry not found.** An agent harness that called The Curator from this computer in the last 3 days, or whose connection is open now, but whose settings entry The Curator cannot find, reads **Connected · entry not found**: it is working, so it is not counted and Setup offers no second Connect. Once it has made no call for 3 days and its connection is closed, it **Needs you**: Setup lists **<Agent> lost its connection**, and **Reconnect** opens its Connect step. The project page says the same (**Lost its connection**, with **Fix in Setup** opening that same Connect step), and an older save from this computer no longer counts as proof that it is connected.
> - **The Handoffs ◆ follows Setup.** A project page's **Handoffs** tab carries a ◆ only when the project really needs you; since v4.19.0 a lone **Update available** is a quiet count there, as in the sidebar. None for a project with no folder on this computer, one while a team project waits for your choice.
> - **Outcomes and Undo.** Each thing done while Setup is open is one line with its own **Undo**. After you close Setup, **More, when you need it › Recent changes** lists every change Setup made on this computer in the last 30 days, each with **Undo**.
> - **Remove from this computer** (v4.18.0): one red outline button on an agent harness's own item, the reverse of Connect, with a preview and Undo for 30 days; see [§5b](#remove-from-this-computer-v4180).
> - **Changes to commit.** After instruction files change in a git repository, ONE row says *‹projects› have changes to commit*. **Copy the request for my agent** copies one request that commits only those files; paste it into an agent that can use git. **They're committed** clears the row. *(Since v4.21.0 the row is read from git each time: it goes by itself once the work is done, or the project is deleted; **They're committed** asks git again at once.)*
> - **Commit or push, project by project** *(v4.21.1)*. A project whose files wait shows a small amber button in the projects list: **Commit** (changed, not committed yet) or **Push** (committed, but not pushed, so your other computers can't get it). Press it and Setup opens on that project, with a request for that project's folder only. The project's own page says the same under **Needs you**. When several projects wait, **What is left** has one request for all of them, and they count as one thing.
>   1. Press **Commit** or **Push** beside the project.
>   2. Press **Copy the request for my agent** and paste it into an agent that can use git.
>   3. The agent looks on GitHub first. If another of your computers already sent the same text, it only brings your folder up to date and commits nothing. If not, it commits only the files named and pushes only the branch you are on. Your other changes stay as they are, and it tells you they are there. It never pushes work of yours: if you have commits of your own that are not pushed, it commits the section, pushes nothing and tells you (the section goes along when you push). In any unusual state it stops and tells you why: GitHub went a different way, you have your own words in the same file, you staged another version of it, or a git hook of yours adds other files to the commit (it takes that commit back).
>   4. Press **They're committed** (or **They're pushed**), or just wait. If something still waits, Setup says which project and which file. Where the branch you are on has no branch of its own on GitHub, committed is enough.
> - **Home in three levels.** **An agent can't work** (red — a connect that failed), **Needs you** (amber — a team repository waiting for your choice, a backup need), **When you have time** (grey — Update available, Not connected, changes to commit, Health reviews titled *Your brain · ‹domain›*). One row per project or agent. The rail's Home badge counts red + amber, red when an agent can't work.
> - **Every copy button answers on itself**: it reads **Copied ✓** for about two seconds (or **Couldn't copy**), and a screen reader hears it.
> - **One word per state everywhere.** A project in Agents' brain's sidebar says Setup's word for it (**Needs you**, **Update available**, **Ready**, **Folder not set**, **Not committed yet**, **Not pushed yet**); "N need a step" is retired. Since v4.19.0 a word that asks for something is its own press: **Update available**, **Needs you**, **Folder not set**, **Not committed yet** or **Not pushed yet** selects that project and opens Setup at the step that solves it; the rest of the row only selects the project, and ✓ stays a plain mark. A need only the project's page can solve (a save under another name, newer handoffs waiting) shows a plain **Needs you**: open the project and look at **Handoffs**. **Agents' brain › Agent harnesses** (the sidebar's first row) lists the agents on this computer: in Simple one line each that opens its card in Setup; in Pro a table with where each one's settings live, its skills, the instruction file it reads and when it last asked.

<a id="setups-head-teams-brain-and-the-agent-harnesses-table-v4190-final"></a>
**Setup's head says what is true** (v4.19.0): *Your agents work. 3 things are left.* only when an agent harness is connected and has worked on this
computer; *Your agent is connected, but none has worked here yet.*; or *No agent is connected on this computer yet.*

**Setup** is one panel on the right side of the screen, headed **"Setup · N left"**, or **"Setup · nothing left"** (*Everything is set up on this computer.*). It is about **this computer**. It is a panel, not a wizard: the rail, Ask, the pages and every other screen stay usable while it is open, and it never blocks anything.

- **It opens by itself on a new install, once.** It does so on the first launch, while you have no domain yet and no agent harness connected. Close it with the × at its top right, and it does not open by itself again. An existing install that already has a domain or a connected agent harness is never reopened automatically.
- **You can reopen it at any time** from the **Setup** entry at the bottom of the rail (on every page), and from any **Fix in Setup** door. There is no Setup chip on Home and no Show Setup button in Settings: the rail entry is always one press away.
- **What is counted.** Each project and agent that needs something, changes to commit or push (once for all projects, because one request does them all), and **Get started** and **Your brain** until they are ready. **Backup** counts once Backup has seen a second computer. A GitHub token that stopped, ends within 14 days or misses a repository counts under **GitHub access**. By default **Team's brain** does not count; **Messaging** and **Orchestrate** never do. The same number stands under **Setup** on the rail.
- **Setup is one quiet row on Home.** While a required section is not ready, Home shows ONE row, **Setup: N steps left**, with one **Fix in Setup** that opens Setup at the next section. On a fresh install it reads **Not yet** and never ◆. It becomes a ◆ need, counted once in the rail's Home count, only when a section you started is not ready. An install that already works gets no new ◆ from Setup: a key in `.env` counts as set, pages make a working brain without an in-app conversation, and an agent that already talks to The Curator here counts as connected.
- **Simple and Pro.** Simple says what changes in plain sentences. Pro shows the same items as a table, with file paths, the method and the command or prompt. A warning, a refusal, a backup line or an outcome is shown in both.
- **Wide panel** *(v4.20.0)*. Beside the × at the top right, **Wide panel** (arrows pointing out) gives Setup the whole window beside the rail. On the left stands a tree: what needs you first, then your projects in the projects list's order, your agents, and one line each for the rest (**Find a project** appears above 12 projects). Press an entry and its setup stands at once on the right: its parts as marks, then the one next step, already read, so nothing is written until you press. The page behind waits unchanged and keeps its place. **Open the project ›** (or **Open Agents' brain**, **Open Backup** …) beside the name shows that page with Setup at its normal width beside it, at the same step. Arrows up and down move through the tree, **Enter** opens an entry, **Home** and **End** go to the ends, a letter jumps to the next entry starting with it; focus never lands on nothing. The browser's **Back** returns from wide to normal; **×** or **Esc** closes Setup on the project you chose, or on the page as it was. If you typed something not yet applied, Setup asks first (**Keep editing** or **Discard**). The two arrows keep the place and the step, with what you typed. This computer remembers your choice. In a window narrower than 800 px the button is not shown.

### Pages show, Setup does

Setup is **one place to do, many places to see**. Home, Your brain, Team's brain, Agents' brain, Backup and Settings show state, read-only, with a small route mark where something travels. Where a need exists, one door, **Fix in Setup**, opens Setup docked beside the page at the section, item and step that fixes it, and focus returns to the door when Setup closes. While Setup shows a project's own page, choosing another project in the sidebar shows that project's setup instead (v4.19.0); if you have typed or chosen something there that is not applied yet, Setup stays where it is until you finish or press **Back**. **+ New project** opens Setup's New project. **New domain** and **Start or join** are still their pages' own controls in this release; Setup's Your brain and Team's brain open those pages, with Start or join already open on the door you pressed. Every domain, Shared Brain, project and agent harness on this computer opens its own setup inside the panel; a box filters the list once it holds more than eight items. **Settings keeps preferences only** ([§16](#16-settings)).

### The sections

**Get started**, **Your brain**, **Team's brain**, **Backup**, **Messaging** and **Orchestrate** are one line each under **More, when you need it**; press a line to open its page, and **Back** to return. **Projects** and **Agents** have lines of their own above it. A page that is ready says **"Now you can…"**.

| Section | Counts when | Ready when |
|---|---|---|
| **Get started** | always | an API key is set, in the app or in `.env` (or you chose **I only use agents**), and your knowledge folder is chosen |
| **Your brain** | always | a page exists (asking in the app is offered, never required) |
| **Connect your AI agent** | an agent here needs something (its own line under **Agents**) | at least one agent harness has connected to The Curator and its skills are found |
| **Team's brain** | never by default | you belong to at least one Shared Brain |
| **Agents' brain** | a project here needs something (its own line under **Projects**) | no project in use here needs a step (its folder here, its instruction file, its harnesses' skills and connection); a project never saved anywhere waits for its first handoff. The brief never gates it |
| **Backup** | a second computer has backed up | Backup is connected on this computer and has backed up at least once |
| **GitHub access** | a GitHub token stopped, ends within 14 days, or misses a repository ([below](#github-access)) | every token here does its job |
| **Messaging** | never (optional) | you chose AgentLink, or **Copy messages yourself** |
| **Orchestrate** | never (optional) | Off until you turn it on for a project that two or more agents have saved on; see [§13f](#13f-orchestrate-a-project-several-agents-one-plan). Ready when any project is on |

**One word per state.** A line says **Ready**, **Needs you**, **Not yet**, **Checking…** or **Coming next**; a project or an agent can also say **Update available**, **Folder not set**, **Not committed yet**, **Not pushed yet** or **Not connected**. **Needs you** is the one that asks something of you right now, in Setup and on Home alike; the others wait until you have time. While you connect an agent harness, its page follows the checklist (*"Claude app · 1 step left"*), then **Connected**, and **Not connected** after an Undo.

**Claude & ChatGPT** *(v4.21.0)* is the last line under **Agents**: Claude and ChatGPT on your phone and the web, reading your brain through a small server of your own. It is optional, so it says **Not set up** with an empty ring and is never counted; once set up it says **Connected** with the backup it reads, or **Update available**. Every step: [§15c](#15c-your-brain-on-your-phone-claude--chatgpt).

The first time Setup uses a word it says what it means in one quiet line: a **domain**, an **agent harness**, the **MCP server**, **skills** and a **handoff**.

**Agents' brain** lists the projects in use on this computer first (an agent harness here named the project in the last 14 days, or saved it from here in the last 30), then every other project, each openable; a project opens its own setup: folder, instruction files, harnesses here, first handoff, brief. The project's folder is a need only for a project in use here; for any other it reads **Set up later**. A domain's own project holds knowledge rather than a repository and has no folder row. Setup never shows a code such as `repo_not_set` in Simple.

**Get started's API key.** The section says whose key it is: your own key from an AI provider, who bills you for what you use (Google Gemini has a free tier). **Where to get one ›** opens the three providers' key pages; you paste the key in Settings › AI model & keys. **Only using agents? You don't need an API key.** stays under it.

**The ring on the rail stands still.** It is closed when nothing is left, and it does not spin.

<a id="github-read-only-token"></a><a id="github-read-only-token-v3652"></a>

### GitHub access

*(v4.20.0)* **Setup › GitHub access** is the one page for every GitHub token on this computer: one row per token you really use. Every other page shows how its token stands and leads here. The page is always in Setup's list, also before you have a token.

| Token | What for | Which repositories | Permission on GitHub |
|---|---|---|---|
| **Backup** | your knowledge folder, between your computers | your backup repository only | **Contents: Read and write** |
| **Shared Brain** (one each) | its pages, and its Team projects | its repository only | **Contents: Read and write**; somebody who only reads: **Contents: Read-only** |
| **Your code** (one per GitHub owner) | [documents](#foundations--the-files-that-travel-with-a-project) from GitHub, and whether a task's [pull request](multi-harness-guide.md#what-you-see) was merged | those its row names | **Contents: Read-only** |
| **Claude & ChatGPT** *(v4.21.0)* | lets your own server read your brain for Claude and ChatGPT on your phone and the web ([§15c](#15c-your-brain-on-your-phone-claude--chatgpt)) | your backup repository only | **Contents: Read-only** |

**Your code is optional.** Nothing reminds you of it if you never set it. To add the first one when no row of your code is listed yet (no project here uses one, or its folder is on another computer), press **Add a token for your code…**, type one of its repositories (`owner/name`, or its address on GitHub) and press **Continue**: the steps below follow for that owner. A fine-grained token reaches one GitHub owner (your account, or one organization), so code at three owners has three rows.

**Give a row a new token.** Press **Replace…** (or **Add…**) on its row:

1. **Open GitHub.** **Create the token on GitHub** opens GitHub's own form with the name, the owner, the permission and an end date in one year filled in.
2. **Pick the repository** under *Only select repositories*. The step names the ones it needs. Press **Generate token** and copy it.
3. **Paste it here.** The Curator asks GitHub what it opens and until when it works, and shows you. Then press **Save**.

The old token stays until GitHub has confirmed that the new one does its job. If GitHub cannot be reached, gives no clear answer, or the token opens too little, nothing is changed. What you pasted is sent only to GitHub, and never shown again, not even a part of it.

**The end date.** One year is filled in. GitHub also allows a token with no end date, unless an organization sets a limit. The row shows how long a token still works, or *No end date* when GitHub names none (*End date not known* only when GitHub has not answered yet).

**Change a token on GitHub instead of making a new one.** A fine-grained token's repositories and permissions can be changed on GitHub: GitHub › Settings › Developer settings › Personal access tokens › Fine-grained tokens, open the token, change it, and press **Update**. The token stays the same, so nothing is pasted again; open **GitHub access** again and The Curator asks GitHub what it opens now. From **14 days** before its end, or when GitHub refuses it, the row needs you and Setup counts it.

**A new project is not in the token.** When you start to orchestrate a project whose repository your token does not include, the row names it with **Add ‹repository›…**. Setup counts it as *when you have time*.

**You are a guest in somebody's repository.** GitHub then answers *Cannot find the specified resource owner*: for a guest it has only the older kind of token (**classic**, it starts with `ghp_`). **Then you need the older kind** in the step opens that form. A classic token opens **everything** your GitHub account can open, and The Curator uses it for that repository only. Give it an end date, and delete it on GitHub when you no longer need it.

**An organization may have to approve.** Until an owner of the organization approves the token, GitHub says that it cannot open the repository. Nothing is saved yet: leave the step open and press **Check again** after the approval. If you close it, you paste the token again or create a new one.

**Each computer has its own tokens.** Backup never carries them. A second computer gets its own.

**Remove one.** A token of **Your code** has **Remove the token** in its step. Backup's goes with **Disconnect…** on the Backup page, a Shared Brain's with **Leave** on its page, the Claude & ChatGPT token with **Remove…** on its row (a new one on its row goes straight to your server). The token still exists on GitHub: delete it there too.

**From an earlier version.** The GitHub read-only token you saved in Settings is still there and goes on reading; you enter nothing again. It is the row **Your code**. Give its owners tokens of their own when you want to.

### The rail's bottom group

| Item | What it shows | What a press does |
|---|---|---|
| **Setup** | A ring with the number that is left under it. A mark sits on the ring when something stops an agent from working. | Opens or closes the Setup panel |
| **Backup** | Its icon, with a number when Backup has something waiting (99+ at most) | Opens Backup |
| **Pro** | A switch | Turns Pro on or off on this computer; it is the only Pro switch in the app |
| **Light / Dark** | A sun and a moon | Switches the theme |
| **Settings** | The cog | Opens Settings |

### Connect your AI agent, in three steps

Setup walks it: **which harness and what for** (Knowledge · Build a project · Join a team), **preview what will change** and who does each part (**Connect it for me** or **Let my agent do it**), then **watch the checklist** until it turns green. The steps, the four automatic harnesses and Custom, the operating-system matrix, the instruction-file rule, skills, the Claude app and a second computer are in [§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do), and nowhere else.

### Join a team — what works now

- **Now:** a Shared Brain invite code (it starts with `sbi_`) opens Team's brain's join flow, filled in. You still make your own GitHub token there, because the invite carries no token, no admin code and no AgentLink link. Setup's **Team's brain** row turns ready once the membership shows.
- **An invite can name an AgentLink contact** by name and short ID only. The AgentLink invite link itself is a one-time secret, so it travels separately, person to person, and you accept it in AgentLink.
- **Team projects** (v4.19.0) run on the same GitHub repository: [§13g](#13g-team-projects-working-with-other-people-v4190). **Coming next, not in this release:** Messages inside the app. Until then, **Messaging** offers **Copy messages yourself**, which means the app writes each message for you to copy, or you set up AgentLink in its own app.

### The Mac app, the Windows app and developers

Setup is the same in every install. The Mac app and the Windows app start with no domains if you already have a knowledge folder elsewhere, because they never go looking for one: point the app at your folder under **Settings › Knowledge folder**, and your domains appear. [Moving an existing wiki](#moving-an-existing-wiki-into-the-app) has the steps.

Developers on the browser install can also put `GEMINI_API_KEY=…` in a `.env` file. Keys saved in Settings take priority over `.env`; a key that lives only in `.env` also ticks off **Get started** (the app uses it). Setup opening by itself on a first run never reads `.env`.

---

## 5b. Connect an agent harness: what it needs, and what you do

**This is the one chapter that says what an agent harness needs and what you do about it.** Every other page, the app's own ⓘ cards and the README point here and do not repeat it. An **agent harness** is the app an AI agent runs in: the Claude app (with its Code tab and Claude Code), Codex, Antigravity, OpenCode, or any other. Setup ([§5](#5-first-run--the-setup-panel)) is the only place in the app that connects one, and every change it makes there has an **Undo**: at the end of Connect, the skills and the instructions, and on the harness's own item (**Undo the last change…**), for 30 days.

### Which harnesses count on a project (v4.18.0)

A harness on a project is in one of these states, and Home, the sidebar, Setup and the project page all use the same one.

| State | When | What you see |
|---|---|---|
| **Can continue** | Its four pieces (below) are in place here and it has **read the project or saved it** from this computer (since v4.19.0 a read is enough: it no longer has to save first; its line says *read 5 min ago* or *saved 5 min ago*) | Green; nothing to do |
| **Needs you** | A piece is missing on this computer for a harness that works on this project | ◆, counted, with **Fix in Setup** |
| **Ready to start** *(was **Not here yet** until v4.19.0)* | Connected here with nothing to fix, but it has not read or saved this project on this computer | Quiet, with no warning: *Nothing to fix. Start it once on this computer.* Say "continue" in it. If it saved the project on another computer, that is said as a plain fact (*no save from there yet* is not a fault); no ◆, no count, no **Fix in Setup** |
| **Not on this project** | It has never saved the project, on any computer | Quiet and off: no ◆, no count, no notices about its connection, skills or instruction file. Its row opens its reader, where Setup's door sets it up. It joins with its first save, or when the orchestrator gives it a task ([§13f](#13f-orchestrate-a-project-several-agents-one-plan)) |
| **Not connected here · removed from this computer** | You removed it here ([below](#remove-from-this-computer-v4180)) | Quiet; nothing asks about it again on this computer |

Two more rules keep the words the same everywhere:

- **Instruction files.** One check decides what a file's Curator section is. An earlier section The Curator wrote is a grey **Update available · still works**, never ◆; your own working-state section has nothing to do; an `AGENTS.md` that is a link to `CLAUDE.md` is one file. When a file is the need, the line names it and says why, for example *"AGENTS.md is missing: Codex reads only AGENTS.md"*.
- **Claude Code (terminal)** is the command-line Claude Code, with its own settings in `~/.claude.json`, named apart from the Claude app's **Code tab** (part of the Claude app's row). A terminal without a connection of its own is not listed as something to set up. Connecting the Claude app does not connect the terminal (v4.21.0; its row said *Connected in the Claude app only*), and while only the Claude app is connected, a call or save under the name *Claude Code* is the Code tab's: it counts for the Claude app's line (a project you work on in the Code tab reads *Can continue* there), and it never lists the terminal, never turns it green and never says *Connected · entry not found* ([§5d](#claude-code-in-the-terminal-is-its-own-agent-harness)).

### The one-minute picture

A harness can continue a project on a computer when **four pieces** are in place there. Three are set up once per computer or per copy of the code folder; one is the project's own and travels with Backup.

```mermaid
flowchart LR
    subgraph H["A harness on THIS computer needs"]
        P1["① the connection<br/>MCP server entry + skills"]
        P2["② its own handoffs folder<br/>one per harness × computer"]
        P3["③ an instruction file<br/>CLAUDE.md or AGENTS.md<br/>one per copy of the code folder"]
        P4["④ the brief + foundations<br/>one per project"]
    end
    P1 --- R1(["this computer only<br/>set up again on every computer"])
    P2 --- R2(["Backup<br/>Back up now on both computers"])
    P3 --- R3(["the project's own git<br/>commit, push, then git pull"])
    P4 --- R2
```

| Piece | What it is | How many | Travels by | What you do |
|---|---|---|---|---|
| **① The connection** | The MCP server entry in the harness's own settings (it starts My Curator, The Curator's MCP server) and the two skills (`my-curator`, `curator-continuity`) | One per harness, **per computer** | **This computer only.** Nothing carries it. | Connect the harness on each computer (below) |
| **② Handoffs** | The notes the next agent continues from, kept in `state/<project>/<scope>/<computer>/` | One folder per **harness × computer**, so two computers never write the same file | **Backup** (your private GitHub repository), and the **fast lane** beside it if you turned it on | Nothing to set up; **Back up now** on the computer that saved and again on the one that continues, or, kept in step, wait about 2 minutes ([§15](#the-fast-lane-keep-your-computers-in-step-v4180)) |
| **③ The instruction file** | The Curator's short section in `CLAUDE.md` or `AGENTS.md`, plus the one-line `.curator-project` marker | One per **copy of the code folder** (each computer's clone has its own) | **The project's own git**, never Backup | Commit and push it on one computer; `git pull` on the other. Or keep it on this computer only (below) |
| **④ Brief and foundations** | The project's standing instructions and reference documents | One per project, the same for every harness and every computer | **Backup** | Nothing; they arrive with **Back up now** |

Each row on screen names its route (*via Backup · 4 days ago*, *from the project's repository · changed today*, *this computer only*, *kept in step · 2 min ago*). What each route carries, and the mistakes people make: [What travels between your computers](multi-harness-guide.md#what-travels-between-your-computers).

### Connect a harness: two directions

Setup › **Connect your AI agent** offers every harness the same two directions. On an agent's card (v4.17.1) **Connect** is the button and **Let my agent do it** is one quiet link beside it that copies the prompt; the full step-by-step (pick a harness and what it is for) shows both side by side, in Simple and Pro. Both lead to the same result.

```mermaid
flowchart TB
    A["Setup › Connect your AI agent › pick a harness<br/>(and what it is for: Knowledge · Build a project · Join a team)"] --> B["① Connect it for me<br/>one press · a preview first<br/>a copy of each file kept · Undo for 30 days"]
    A --> C["② Let my agent do it<br/>copy one prompt into the harness"]
    C --> D["the agent runs The Curator's own installer<br/>my-curator setup (preview, then --yes)<br/>and may commit the instruction file"]
    B --> E["The live checklist<br/>MCP server connection · skills · agent instructions<br/>green at that harness's first real call"]
    D --> E
```

| | **Connect it for me** | **Let my agent do it** |
|---|---|---|
| Who does it | The Curator, when you press **Connect ‹harness›** | Your agent, from one prompt you paste |
| When to use it | The harness and your operating system are one of the verified pairs below | A combination The Curator has not verified, a **Custom agent harness**, choosing the project folder, or a computer where nobody presses in the app |
| What runs | The same installer in both cases: the harness's own add command where it is installed, else a file change at a location verified for your operating system | `my-curator setup --harness <id> [--project <domain>/<project>] [--repo <folder>]`, preview first, then `--yes`. The agent never hand-edits a settings file |
| What you see first | A preview, one row per change, and who does each part | The agent shows you the preview and applies it only after you say yes |

**Five harnesses are connected automatically (four on Linux, where the Claude app has no build); every other one is Custom.**

| Harness | Connected for you by | Skills | Instruction file | Restart it |
|---|---|---|---|---|
| **Claude app** (chat and its Code tab; Claude Code is its own row) | The app's settings file `claude_desktop_config.json`, only while the app is fully quit | Not a folder: you upload the two skill ZIPs once (below) | None for chat | Open the Claude app again |
| **Claude Code** | Its own command, `claude mcp add --transport stdio --scope user` (`~/.claude.json` is never edited by hand) | `~/.claude/skills` | `CLAUDE.md` | Start a new session |
| **Codex** | Append-only `~/.codex/config.toml`; then Codex's own `codex mcp get` (the copy inside the ChatGPT / Codex app too) checks that Codex sees it | `~/.agents/skills` | `AGENTS.md` | Restart Codex |
| **Antigravity** | Its own command, `agy mcp add`; else `~/.gemini/config/mcp_config.json` | `~/.gemini/config/skills` | `AGENTS.md` | Restart Antigravity |
| **OpenCode** | Its global settings, written directly (never its `opencode mcp add`): one entry under `mcp.servers`, in `opencode.jsonc` when you have one (OpenCode reads it last), else `opencode.json`; any other My Curator entry in either file is taken out, comments kept; then OpenCode's own reading of its settings checks it | `~/.agents/skills` | `AGENTS.md` | Restart OpenCode |
| **Custom agent harness** (Cursor, Cline, Gemini CLI, Zed and every other) | Never written by Setup: the prompt gives your agent the setup text to add to its own settings | By the prompt | `AGENTS.md`, the shared convention | As the harness says |

Cursor was a named harness in v4.16 and is **Custom** from v4.17.0, so the list never grows into a catalogue. **Connected** means the harness itself sees My Curator (from v4.17.1): after every write Setup asks the harness — its own command where it has one, else the exact file it loads — and a write it does not see says so ("does not show My Curator yet") instead of "done"; Undo puts it back. A project with no folder on this computer yet is not a failure: Setup connects the harness and asks for the folder for the instruction file. A harness not on PATH is still found when its own desktop app carries the command (the Claude app, the OpenCode desktop app). An older OpenCode on PATH never wins over the newer command the OpenCode desktop app carries: the program is chosen by what it can do, not by its place on PATH.

#### Which operating system gets a press

**Press** means **Connect it for me** writes it. **Prompt** means **Let my agent do it** (or the setup prompt) does that part, and the row says so in one line. A settings folder that is a link is never written; the prompt does that part.

| Harness | macOS and Windows | Linux |
|---|---|---|
| **Claude app** | MCP entry: press, with the app fully quit (Windows: system tray › Quit) · skills: you upload | The same where the Claude app exists (it has no official Linux build) |
| **Claude Code** | MCP entry, skills, `CLAUDE.md`: press | The same |
| **Codex, Antigravity, OpenCode** | MCP entry, skills, `AGENTS.md`: press | The same |

All four saved a handoff on a real Windows PC on 2026-12-15 ([what was checked](windows-app.md#connecting-your-agent-harnesses-on-windows)). Where Setup meets a place it has not verified, it does not write; that part is a **prompt**. On Windows, `~` is `%USERPROFILE%` and the Claude app's settings are under `%APPDATA%\Claude` (a packaged install may use another folder; Setup says so and does not guess).

#### The Claude app: quit first

The Claude app's chat reads its settings only when it starts, and rewrites that file at times. So Setup writes it only with the app **fully quit** (closing the window is not quitting). While it runs, the one button reads **Connect after quitting Claude**; Setup never quits another app for you. A Claude app **extension** that would need no quit is built but **not on yet**: it switches on only after its proof, so for now the quit route is the only one and the extension is never offered as a step. Claude Code and the Code tab never need a quit.

**Claude is installed, but there is no Connect button?** Then Setup says why, exactly where the button would be, with what to do. On a new computer it is nearly always this: the Claude app was never opened, so it has no settings file yet (*Open the Claude app once first*). On Windows:

1. Open the Claude app and sign in.
2. Quit it fully: right-click its icon in the tray, beside the clock (perhaps behind the **^** arrow), and press **Quit**. Closing its window is not enough.
3. Go back to Setup and press **Check again**. Now it shows what will change, with **Connect**.
4. Press **Connect**, then open the Claude app again.

If you press **Check again** and nothing changed, Setup says so. If Claude still runs, it says *Quit the Claude app first*. On a Mac, Setup can connect a Claude app that was never opened. The two skill downloads below are the last part, not the connection.

The Claude app's **skills** are an upload, because the chat does not read skill folders and The Curator cannot see your Claude account. **Download my-curator.zip** and **Download curator-continuity.zip** save one file each, and both buttons stay: press again for a file that did not arrive. Upload each under Customize › Skills › Upload a skill (or Plugins › Add › Upload plugin, depending on the app's version). This row never counts as a step left. On a Mac the Claude app keeps a read-only local copy of the skills you uploaded to your Claude account (delivered as plugins; an older synced folder is read too, and the newest copy of each skill counts); Setup judges the **Claude app's own skills** from that copy (by content, never by a version stamp the upload may lack), so an earlier release's skills read **Update available**, with the versions in Pro (for example *v4.17.1 in your account · v4.18.0 available*) and the hint: *To update, upload each skill folder's zip in the Claude app: Customize › Skills (once per Claude account).* Without a local copy the row says so in plain words: this computer holds no copy of your Claude account's skills, and an upload counts for every computer on the same Claude account. That is not a fault. On Windows the same copy is read from `%APPDATA%\Claude\rpm` (measured on one real Windows computer on 2026-12-15, Claude app 19.9903.1.0; the reader is **not tested** on other Windows computers); on Linux there is no such copy, and the row reads **Not checked here**.

### Instruction files: which file does my harness read?

The same Curator section goes in every file. Which file a harness reads is the harness's rule, not ours:

| Harness | Reads | Notes |
|---|---|---|
| Claude Code and the Claude app's Code tab | `CLAUDE.md` | Reads `AGENTS.md` only when there is no `CLAUDE.md`, `.claude/CLAUDE.md` or `CLAUDE.local.md` (Claude Code 2.1.277 and later) |
| The Claude app's chat | none | It has no instruction file |
| Codex | `AGENTS.md` | `AGENTS.override.md` beside it replaces it; a 32,768-byte cap |
| OpenCode | `AGENTS.md`, else `CLAUDE.md` | A folder's `AGENTS.md` always wins |
| Antigravity | `AGENTS.md` (and `GEMINI.md`) | Never `CLAUDE.md`. Setup writes `AGENTS.md` and only reports an old section in `GEMINI.md`, read-only |

Two harnesses opening the same folder share the same files. **Creating a file can switch another harness off the file it was reading**, so v4.17.0 scans the folder first and follows one rule: **prefer adding to an existing file over creating a second one.**

| The folder holds | Setup adds the section to |
|---|---|
| `AGENTS.md` only | `AGENTS.md`; it never creates `CLAUDE.md` |
| `CLAUDE.md` only, and only Claude Code or OpenCode here | `CLAUDE.md` |
| `CLAUDE.md` only, with Codex or Antigravity here | Both: `AGENTS.md` has to exist for them, and Setup warns that OpenCode then stops reading `CLAUDE.md` |
| Both | Both |
| Neither | `AGENTS.md` if any harness other than Claude Code is here, else `CLAUDE.md` |

**Keep it on this computer only.** In a team's repository a new `CLAUDE.md` or `AGENTS.md` becomes visible to the team once someone commits it. Setup offers **Keep it on this computer only**: a new, untracked file (and `.curator-project`) is listed in the repository's own `.git/info/exclude`, on press, after a preview, with a backup and Undo like every Setup write. The trade-off is said on screen: the file then does not travel to your other computers or your team. A file the repository already tracks cannot be hidden this way. A file the repository's remote already has but this copy lacks is never created here: Setup says to update your copy with `git pull` first. Setup never commits; the app tells you when a file is **not committed yet**, and "Let my agent do it" may commit and push it for you.

**An older section** shows **Update available** (never a need) with one button, **Update**. A section you edited by hand is never replaced; Setup offers **Copy the new text** instead. In a file that Antigravity reads (`AGENTS.md`, `GEMINI.md`), an older known section is a need, because the oldest wording can stop Antigravity answering ([errors](errors.md#antigravity-says-models-unavailable-http-429-resource_exhausted)).

### Skills: Update available, never "not working"

Setup compares the installed skills with the versions this app has shipped. **A copy equal to this app's** is ready. **A known older copy** is ready with a quiet **Update available · still works** and one press, **Update the skills**. **A copy that matches no known version** (newer than this app, or edited by you) is ready and is never replaced without your say-so, so a computer running an older app can never downgrade newer skills. **Missing** is a need. The Claude app's skills are the upload above.

**Both skills, always (v4.19.0).** Setup installs `my-curator` and `curator-continuity` whatever you connect an agent for (knowledge, building, joining a team); before, an agent connected without a project got only the first. An agent that has one of the two reads **1 of 2 skills** everywhere (Agent harnesses, Setup, Home, the project page and `my-curator doctor`), with one press, **Add**, for the missing one; a copy that is newer than this app's, or changed by you, is left byte for byte. The word is amber only for an agent that is in use on a project, otherwise a quiet update mark.

**Which skill is old, and what is new (v4.20.0).** An agent harness with an older skill says which one: *Its skill my-curator is from an earlier version of The Curator. It still works.*, followed by one sentence on what the newest skills add. For the **Claude app** the skills live in your Claude account, so you upload them yourself, and its card in Setup shows the three steps: **Download** the zip of each old skill (one press, one file), in the Claude app open **Customize › Skills › Upload a skill** and choose it (it replaces the one there), then come back and press **Check again**. If this computer still sees the earlier copy, the card says so: the Claude app may need a while or a restart to bring the new one here, and nothing is wrong meanwhile.

### Hide an agent harness you don't use (v4.20.0)

An agent harness that The Curator only found on this computer (no settings entry of its own, no open connection, no task, no use in the last 14 days) has a quiet **I don't use this one** at the end of its page in Setup. It is then no longer listed or counted on this computer. The line **Hidden on this computer**, at the end of Setup's agents, lists the hidden ones, each with **Show again**; one also shows again by itself when you connect it or use it here. A harness that is connected has **Remove from this computer…** instead (below).

### Remove from this computer (v4.18.0)

Connect's exact reverse, through the same installer. Open the harness's own item in Setup (**Agents** › the harness); when The Curator finds its entry, the card has one red outline button, **Remove from this computer…**. It previews first, then **Remove** or **Keep it**.

| | |
|---|---|
| **Comes out** | Only The Curator's `my-curator` entry in that harness's settings, and The Curator's skill folders when no other connected harness on this computer reads them and you have not edited them |
| **Stays** | Your other MCP servers, the rest of the file, your instruction files, your brain and your projects. Your other computers are not changed |
| **Undo** | On the outcome line, or in **Recent changes** for 30 days; it puts everything back as it was |
| **Per harness** | Claude Code is removed with its own command (`claude mcp remove --scope user my-curator`); a session already open keeps The Curator until you start a new one. The Claude app must be quit first; skills you uploaded are removed in the Claude app (Customize › Skills). A custom agent harness (Cursor and others) has no Remove: delete the `my-curator` entry in its own MCP settings |

Afterwards the harness reads **Not connected here · removed from this computer**, and nothing asks about it again here.

### A second computer: Add this computer

Everything marked "this computer only" is set up again on each computer, and only that. The empty **Your brain** has **Get it from GitHub**, and Setup's **Get started** asks **Already using The Curator on another computer?** Both open **Add this computer** ([every press](#your-brain-is-empty-three-ways-to-begin)), three steps:

```mermaid
flowchart LR
    S1["① Backup<br/>connect the SAME GitHub repository<br/>Start from GitHub's copy"] --> S2["② Agent harness<br/>connect each harness here<br/>(its connection never travels)<br/>an API key, unless you only use agents"] --> S3["③ Project folders<br/>pick each project's folder<br/>found by its .curator-project"]
```

- After `git pull` on the second computer, a `CLAUDE.md` or `AGENTS.md` with a current section counts as **done** once the project folder is known there; Setup finds it from `.curator-project` and offers it as a one-press pick. Setup then asks only for what never travels.
- A harness here that reads a file the repository lacks gets the guided flow above, then you commit and push so the first computer gets the file too. If the first computer created the file and never committed it, Setup says *not committed yet · your other computers won't get it*.
- Step 1 also asks once, after Backup is connected, **Keep your computers in step automatically?** (the fast lane, [§15](#the-fast-lane-keep-your-computers-in-step-v4180)); it is the only place that switches it on.
- A **handoff** appears on the second computer after **Back up now** on both, or within about 2 minutes if the computers are kept in step. A harness is **Can continue** there once it has read or saved the project there; until then it is **Ready to start**.
- The project folder, the API key, the GitHub token for Backup and the connections are per computer. The knowledge folder, projects, briefs, foundations and handoffs come with Backup.

### What a session looks like

```mermaid
sequenceDiagram
    participant H as Harness
    participant F as Instruction file
    participant M as MCP server (this computer)
    participant S as state/ in the knowledge folder
    H->>F: reads it when the session starts
    F-->>H: call get_project_context first
    H->>M: get_project_context(project)
    M->>S: brief, foundations, newest handoff
    M-->>H: the context
    Note over H: works on the project
    H->>M: save_working_state(its own scope)
    M->>S: its own folder only
    Note over S: Backup carries it to your other computers
```

The connection turns green at the harness's **first real call** (since v4.19.0 a read is enough, no save needed): a harness reads its MCP list only when it starts, so a written entry proves nothing yet. Until then the row reads *Waiting for ‹harness› to start it · quit and reopen*; after five minutes, *Not started yet*, with **Check again**.

### When something is wrong

| What you see | What it means | What you do |
|---|---|---|
| A row says **Needs you** on Home, Agents' brain or a project page | A required piece is missing on this computer | Press **Fix in Setup**; Setup opens docked beside the page at that item |
| A need Setup has no step for: an agent harness **saves under another name**, or the project's mark is not committed or not pushed | The fix is a message to your agent harness, not a setup step | On the project page the row offers **Copy the fix message** (or the command to copy); paste it into that harness. Home's row opens the project |
| *Waiting for ‹harness› to start it* | The entry is written; the harness has not started it | Quit and reopen the harness |
| *Not started yet* | Five minutes passed with no session | Restart the harness, then **Check again** |
| *Open the Claude app once first* | The Claude app is installed but was never opened, so it has no settings file | Open it, sign in, quit it fully, press **Check again** |
| *Add The Curator to the Claude app yourself* | Setup can't be sure which settings file the Claude app reads, or may not change it; the sentence says which | **Copy the entry**, add it in the Claude app under Settings › Developer › Edit Config, quit and reopen the app |
| **Connect after quitting Claude** | The Claude app is running | Quit it from the menu or the system tray, then press the button |
| *not committed yet · your other computers won't get it* | The instruction file exists only here | Commit and push it, or choose **Keep it on this computer only** |
| *older here · update it with git pull* | This copy of the code folder is behind | Run `git pull` in the project folder |
| A handoff from another computer is missing | It has not reached Backup, or has not been brought in | **Back up now** on the computer that saved, then here |
| Antigravity says *models unavailable* | An old Curator section in `AGENTS.md` or `GEMINI.md` | **Update** the section ([errors](errors.md#antigravity-says-models-unavailable-http-429-resource_exhausted)) |
| A refusal such as *location unverified* | Setup does not write where it has not verified | Use **Let my agent do it** for that part ([every refusal](errors.md#setup-refusals-when-connecting-an-agent-harness)) |

### Reference

**What connecting writes, and what it never does.** It writes the `my-curator` entry in the harness's own settings (nothing else in that file), the skill folders `my-curator` and (for **Build a project**) `curator-continuity`, and The Curator's section of the project's `CLAUDE.md` or `AGENTS.md` plus `.curator-project`. Every write is previewed first and fixed to the files it read; a copy of each file is kept in the app's own data folder on this computer (never beside your file, so never in git); Undo puts it back for 30 days and refuses, naming the file, if something changed after the write. It never installs hooks (`my-curator install-hooks` stays a command), never commits, stages or pushes, never edits text you wrote inside The Curator's section, never writes a folder you did not choose or a location it has not verified for your operating system, and never puts an API key or GitHub token in any of these files.

**The project folder.** **Choose…** opens your operating system's own folder picker (the desktop app's dialog; on the browser install a native picker where one is safely available, else the path field). The path field also takes a pasted path, and folders whose `.curator-project` names this project are one-press picks. Every path is vetted: not your user folder, not the knowledge folder, no folder reached through a link.

**The command door.** `my-curator setup` is the same installer as a command. It never asks a question, so an agent can run it; repeating it changes nothing.

| Option | What it does |
|---|---|
| `--harness <id>` | `claude-code`, `claude-desktop`, `codex`, `antigravity`, `opencode` or `custom`. Required. |
| `--name "<label>"` | With `custom`: the harness's name |
| `--role knowledge` / `build` / `team` | What the connection is for |
| `--project <domain>/<project>`, `--repo <folder>` | The project, and its folder (accepted only in your own shell) |
| `--only mcp,skills,instructions` | Limit the change to some parts |
| `--keep-local` | With `--project`: the files Setup creates stay on this computer only |
| `--yes` | Apply exactly the plan just previewed. Without it nothing is written. |
| `--json`, `--runs`, `--undo <run-id>` | JSON output; list recent changes on this computer; put one back (preview first, `--yes` to do it) |

Exit codes: 0 done or nothing to do, 1 a part was refused (the first refusal's reason goes to stderr), 2 misused. **Where the command lives:** a source install has `bin/curator.js`, and `npm link` puts `my-curator` on your PATH. The Mac and Windows apps do not put it there; the setup prompt carries the setup text so an agent can still add the entry by hand when the command is not found.

**Other harnesses (Custom).** Where a few well-known ones keep their files, for the setup text the prompt gives your agent: Gemini CLI `~/.gemini/settings.json` · Cursor `~/.cursor/mcp.json` · Cline `~/.cline/data/settings/cline_mcp_settings.json` · Zed `settings.json` (`context_servers`) · GitHub Copilot `~/.copilot/mcp-config.json`. Makers rename and move things often; the app never asserts a location it has not checked.

**Hooks** (optional, per computer) are a command, not part of Setup: [`my-curator install-hooks`](#13c-making-capture-real--the-command-the-hooks-and-the-meter). **Developers:** the technical model (channels, the one-writer rule, the installer's safety) is [multi-harness-architecture.md](multi-harness-architecture.md).

---

## 5c. Step by step: what is new in v4.20.0

This chapter teaches each new thing of version 4.20.0 from the start. Every part has the same shape: **what it is** in one sentence, **when you need it**, the **steps** with the exact words on the buttons, **what you see when it worked**, and **what to do when it did not**. You can read one part alone.

Four words come back often:

| Word | What it means |
|---|---|
| **Setup** | The panel on the right side of the window where everything is set up. Open it with **Setup** at the bottom of the rail (the column of icons on the left). |
| **Agent harness** | The app an AI agent runs in: Claude Code, the Claude app, Codex, Antigravity, OpenCode, Cursor. |
| **GitHub token** | A password that GitHub makes for one app, with only the rights you give it. You make it on GitHub and paste it into The Curator. |
| **Repository** | A folder on GitHub, with its history. Your backup is one; a Shared Brain is one; your code is often one. |

In this chapter:
[The wide Setup](#the-wide-setup-a-map-of-everything) ·
[GitHub access: your GitHub tokens](#github-access-step-by-step) ·
[Connect Backup](#connect-backup-step-by-step) ·
[When both computers changed the same file](#when-both-computers-changed-the-same-file-a-kept-copy) ·
[The Tasks page](#the-tasks-page-step-by-step) ·
[Merged on GitHub](#merged-on-github-how-the-app-sees-your-merge) ·
[Reviews, and "reviewed an earlier state"](#reviews-asked-approved-and-reviewed-an-earlier-state) ·
[New, rename and delete a project](#new-rename-and-delete-a-project) ·
[Hide an agent harness](#hide-an-agent-harness-you-dont-use-step-by-step) ·
[Another copy of a project](#another-copy-of-a-project-step-by-step) ·
[Which skill is old](#which-skill-is-old-and-how-to-update-it) ·
[A Team project, from the first day](#a-team-project-from-the-first-day)

### The wide Setup: a map of everything

**What it is.** Setup can fill the whole window. Then it shows a map of everything on this computer on the left, and the setup of the one thing you chose on the right.

**When you need it.** When you want to see all your projects and agents at once, or go through several of them one after another.

**Steps**

1. Open **Setup** (bottom of the rail).
2. Press **Wide panel**: the button with two arrows pointing out, beside the × at the top right. Your window must be at least 800 pixels wide, otherwise the button is not shown.
3. The left side is a list, top to bottom:
   - **What is left**: the things that need you on this computer.
   - Your **projects**, in the same order as the projects list in Agents' brain. Above 12 projects a field **Find a project** appears: type part of a name.
   - Your **agents** (agent harnesses).
   - One line each for **Get started**, **Your brain**, **Team's brain**, **Backup**, **GitHub access** and the rest.
4. Press a line. Its setup appears on the right: each part with a mark (✓ when it is fine), then the **one next step**. Nothing is written until you press that step's button.
5. To look at the page itself, press **Open the project ›** beside the name (for other lines it says **Open Agents' brain**, **Open Backup** and so on). The page opens, and Setup stays beside it at its normal width, at the same step.

**Keys.** Arrow up and down move through the list. **Enter** opens a line. **Home** and **End** jump to the first and the last line. A letter jumps to the next line that starts with it.

**Leaving it.**

| You press | What happens |
|---|---|
| The two arrows again (pointing in) | Setup goes back to its normal width, at the same place and the same step. What you typed stays |
| The browser's or the mouse's **Back** | The same: back to the normal width |
| **×** or **Esc** | Setup closes. You land on the project you chose, or on the page you were on before |
| Another place on the rail | Setup keeps its place for when you open it again |

**When it did not work.**

| You see | Why | What to do |
|---|---|---|
| No **Wide panel** button | The window is narrower than 800 pixels | Make the window wider |
| **Discard what you typed?** with **Keep editing** and **Discard** | You typed something in a step and did not apply it yet | **Keep editing** to finish it; **Discard** to leave without it |
| Your project is not in the list | The list shows every project; above 12, type its name in **Find a project** | If it is still missing, it is in a domain that is not on this computer |

### GitHub access, step by step

**What it is.** **Setup › GitHub access** is the one page for every GitHub token on this computer. One row per token. Every other page that uses a token shows how it stands and leads here.

**When you need it.** When you connect Backup, join or start a Shared Brain or a Team project, want The Curator to see when you merged a change on GitHub, or when a row says that a token stopped working or ends soon.

**The three kinds of token**

| Token | What it is for | Which repositories | What it may do on GitHub |
|---|---|---|---|
| **Backup** | your knowledge folder, between your computers | your backup repository only | **Contents: Read and write** |
| **Shared Brain** (one per Shared Brain) | its pages, and its Team projects | its repository only | **Contents: Read and write**; somebody who only reads: **Contents: Read-only** |
| **Your code** (optional, one per GitHub owner) | documents copied from GitHub into a project, and whether a task's change was merged | the ones its row names | **Contents: Read-only** |

A **GitHub owner** is the account or the organization a repository belongs to: `ana-kos/website` belongs to `ana-kos`. A modern token (GitHub calls it *fine-grained*) works for one owner only. So if your code is at three owners, **Your code** has three rows.

**What a row shows.** Its name (**Backup**, **Shared Brain · Platform team**, **Your code · acme-demo**), whether it **reads and writes** or **only reads**, the repositories it opens, and how long it still works (*8 months left*, or *No end date*). A row that needs you says why in one sentence. A **Your code** token that no project on this computer uses yet still lists the repository you gave it (*all your repositories* for an older-kind token that opens them all) and says *Saved. No project on this computer uses it yet*.

**Add or replace a token: the three steps**

1. On the row, press **Add**, **Replace**, or **Add ‹repository›** (when only one repository is missing). The step opens, headed for example **GitHub token for Backup**.
2. **Open GitHub.** Press **Create the token on GitHub**. GitHub's own page opens in your browser, already filled in: the name (*The Curator Backup*), the owner, what it may do, and **lasts one year**. Sign in to GitHub if it asks.
3. **On GitHub, pick this repository.** Under *Repository access* choose **Only select repositories** and pick the one the step names. Press **Generate token** at the bottom, then copy the token. GitHub shows it only once. It starts with `github_pat_` (or `ghp_` for the older kind).
4. **Paste it here**, in the field of the step. The Curator asks GitHub right away (*Checking with GitHub…*) and shows, one line each, what the token opens: *Opens website*, and how long it works.
5. Press **Save**. The button is only active when the token does everything this row needs.

**What you see when it worked.** The row shows the token's repositories, a green mark and its time left. The old token, if there was one, stayed in use until GitHub had confirmed the new one. What you pasted goes only to GitHub and is never shown again, not even a part of it.

**When it did not work.** In every case below nothing was saved, and a row that had a token keeps it.

| The step says | Why | What to do |
|---|---|---|
| *That doesn't look like a whole GitHub token.* | Only a part was copied | Copy it again on GitHub. It starts with `github_pat_` or `ghp_` |
| **GitHub doesn't know this token** | A typing slip, or the token was deleted or has ended | Copy the whole token again. If it ended, press **Create the token again** |
| **It cannot open ‹repository›** | The repository was not picked on GitHub, or an organization has not approved the token yet | Pick it on GitHub under *Only select repositories*, or ask an owner of the organization to approve; then press **Check again** |
| **It cannot write there** | The token may only read (on GitHub, *Contents: Read-only*), and this row needs to write. The Curator asks GitHub the way a backup does before it sends, and sends nothing | Press **Create the token again**: the form asks for **Contents: Read and write**. Or change the token on GitHub (**Update**, see above), then **Check again** |
| **GitHub gave no clear answer about writing there** | GitHub could not be asked whether this token may write | **Check again** in a moment; **Save** waits until GitHub has answered |
| **GitHub could not be reached** | No internet, or GitHub is down | Check the connection, then **Check again** |
| **GitHub asks to wait a little** | Too many questions to GitHub in a short time | **Check again** in a few minutes |
| *GitHub says "Cannot find the specified resource owner"?* | You are a guest in somebody's personal repository. GitHub gives guests only the older kind of token | Press **Then you need the older kind**. Read the warning: that token opens everything your account can open. The Curator uses it for that one repository. Choose an end date on GitHub |

**An organization may have to approve.** If the repository belongs to an organization, an owner of it may have to approve your token first. Leave the step open, and press **Check again** after the approval. If you close the step, you paste the token again.

**When a row needs you later.**

| The row says | What it means | What to do |
|---|---|---|
| **Stopped working** · *GitHub refused it* | The token was deleted, or GitHub no longer accepts it | **Replace** |
| **Stopped working** · *It ended on 16 Aug 2027* | Its end date has passed | **Replace** |
| *Ends in 9 days* | From 14 days before the end, Setup counts it | **Replace** before that day, and nothing stops |
| **Can't write there** | The token may only read | **Replace** with one that may write |
| **Can't open it** | GitHub does not let it in; an organization may have to approve | Approve, or **Replace** |
| *‹repository› is not in this token* | You started to plan a project whose repository the token does not include | **Add ‹repository›** |

**Remove a token.** A **Your code** token: its step has **Remove the token**, then **Remove the token** again to confirm. Backup's token goes when you **Disconnect…** on the Backup page; a Shared Brain's when you **Leave** it. The token still exists on GitHub: delete it there too (GitHub › Settings › Developer settings › Personal access tokens).

**Good to know.** Each computer has its own tokens; Backup never carries them. On a second computer you add them again. A token you saved in an earlier version under Settings › Knowledge folder is still there, as the row **Your code**: you enter nothing again.

### Connect Backup, step by step

**What it is.** Backup keeps your knowledge folder (your wiki, conversations and your projects' handoffs) in your own private GitHub repository, and brings it to your other computers.

**Before you start** you need a GitHub account and an empty private repository: on GitHub press **New**, give it a name, choose **Private**, tick nothing else, **Create repository**, and copy its address.

**Steps**

1. Press **Backup** at the bottom of the rail, then **Connect Backup…**. Setup opens beside the page.
2. **Your backup repository on GitHub**: paste the address.
3. Choose one:
   - **Send this computer's folder**: for your first computer. This folder becomes the backup.
   - **Start from GitHub's copy**: for a computer that joins. Your knowledge folder comes from your backup.
4. Make the token right in the step: **Create the token on GitHub**, pick your backup repository under *Only select repositories*, **Generate token**, copy, paste. The Curator says what the token opens ([the token steps](#github-access-step-by-step)).
5. Press **Connect Backup**.

**What you see when it worked.** *Connected to your backup on GitHub.* From now on, press **Back up now** on the Backup page when you start and when you stop working: it brings in what is new on GitHub, then sends what is new here.

**What Setup asks first.** Nothing is sent or replaced before you answer.

| Setup asks | What it means | Your choice |
|---|---|---|
| **Starting from GitHub's copy would overwrite …** | Some files here differ from GitHub's | **Merge — keep both** combines them and deletes nothing here (files you deleted here may come back). **Overwrite my local files** replaces them; what is here now can't be brought back |
| **It can't be connected that way** | GitHub already has files, so sending this folder would overwrite them | **Merge — keep both** |
| **Before you connect** | Folders that are not domains would go up too | **Connect**, or **Connect, and leave out** those folders |
| **This folder is already backed up** | Another copy of The Curator on this computer backs up the same folder to the same repository | **Connect**: this copy joins that history; nothing in your folder changes |
| **Another copy of The Curator already backs up this folder** | …to a different repository, often an older install | **Use that repository instead**, or **Set that connection aside** (its folder is renamed, never deleted) |

**When it did not work.**

| You see | What to do |
|---|---|
| *Paste your backup repository's address first.* | Paste the address from GitHub |
| *Paste a GitHub token first.* | Make and paste the token (step 4) |
| *Backup could not be connected. Nothing was changed.* | Read the sentence under it; the [error list](errors.md#backup) says each one |
| *Connected …, but not everything could be backed up: Backup shows what.* | Open the Backup page: it names the files and why |

**The second computer.** Install The Curator there, then the same steps with the **same repository**, a token for this computer, and **Start from GitHub's copy**. Do not create a domain first: press **Get it from GitHub** in the empty **Your brain** ([every step](#your-brain-is-empty-three-ways-to-begin)). Your domains and projects appear.

### When both computers changed the same file: a kept copy

**What it is.** If you changed the same part of one file on two computers before backing up, Backup keeps both texts: the other computer's in the file, and this computer's beside it in a **kept copy** named `<file>.kept-<this computer>-<time>`.

**What you see.** The result of **Back up now** says so in one sentence and names the file. The kept copy is not a page: it does not show in your wiki or in Obsidian's graph. It travels with the backup, so both computers have it.

**What to do.**

1. Open the file and its kept copy side by side (in Obsidian, or any text editor).
2. Put into the file what you want to keep.
3. Delete the kept copy.
4. Press **Back up now**.

Backup never deletes a kept copy: if the same file conflicts again before you looked, a second copy is added beside the first and the result says an earlier copy is still there. A handoff never needs this: the later save stands whole. Records (the adding record, the log, Health answers) keep both computers' entries by themselves. Details: [Backup](sync.md#when-both-computers-changed-the-same-file-v4200).

### The Tasks page, step by step

**What it is.** When one agent plans the work for the others ([Let one agent plan](multi-harness-guide.md#let-one-agent-plan-orchestrate)), the project's first tab is called **Tasks**. It is one page that shows every task, who has it, and what waits for you.

**How to read it, top to bottom**

1. **Needs you**, in amber. Amber always means *you*: a question from an agent (**Waits for your answer**), a change only you merge (**You merge this one**), a task that waits for your yes. Each row has one button.
2. **The goal**: what the agent that plans works towards.
3. **Who builds what.**
   - You alone, with at most 12 tasks: a box per agent with the task it is on and what comes after.
   - Several people, or more than 12 tasks: one row per person (alone: per agent), one column per state, and large numbers on top.

**The six states**

| State | What it means |
|---|---|
| **To do** | Not started. *after T-004* means it waits for another task |
| **In progress** | An agent is on it |
| **In review** | The work is there and another agent checks it |
| **Blocked** | Only you can go on: an agent asks you something |
| **Merged** | Done: the change is part of the project |
| **Canceled** | Stopped on purpose |

**Finding your way**

| You press | You get |
|---|---|
| A task, anywhere | Its pop-up: its state, its latest handoff and its way so far. **‹** and **›** go to the next task |
| A person | Everything of theirs; the rest folds to one line. **Show all** lets go |
| A large number, such as **14 Merged** | Those tasks |
| The goal | The goal and the decisions. **Read the whole plan** opens all of it ([below](#read-the-whole-plan)) |
| **Find a task** | Type a number (*17*) or words of the title. **Esc** clears it |
| **Earlier** | The whole page as an earlier plan had it. Nothing can be answered there. **Back to now** returns |

**What Earlier can show.** The app keeps each plan from the first plan saved with version 4.20 on. Before that there is no board, and the page says so (*The app keeps earlier boards from the next saved plan on.*). When another person plans, your computer has no earlier boards (*Another person plans this project, …*).

<a id="read-the-whole-plan"></a>**Read the whole plan.** The plan is one text, and the page shows only its goal and tasks. To read all of it, with the decisions, the notes for a review and what changed:

1. Press the goal, then **Read the whole plan**. In Pro, press **SPEC.md · version N** beside *Who builds what*.
2. It opens at the right, for reading. The top says who wrote it and when.
3. **Esc** closes it. The same text opens from [What they read › Plan](#what-they-read--what-every-agent-reads-first).

You cannot edit it here: only the agent that plans changes it. To change something, tell that agent. While you look at **Earlier**, the plan is not offered, because the file is always the plan of now.

**Answering a blocked task.** Its row in **Needs you** says the agent's question. Press its button: it copies a reply for the agent that plans. Paste it into that agent and write your answer at the end.

### Merged on GitHub: how the app sees your merge

**What it is.** When a task is in review and names a pull request (a finished change waiting on GitHub), The Curator asks GitHub whether you merged it. It only reads; it never changes anything on GitHub.

**When it asks.** When you open the project's page, and when you come back to the window. Never in the background.

**What you need, once.**

1. The project's folder set on this computer (Setup › the project › folder), or a project whose documents come from that GitHub repository.
2. A **Your code** token for the repository's owner in [GitHub access](#github-access-step-by-step).

**What you see when it worked.** After you merge on GitHub and come back to the window, the task leaves **Needs you** and shows **Merged on GitHub** with the time. It says nothing about whether the change is already on your website or in your app. The plan file is not changed: the agent that plans updates it at its next `continue`, and is told what the app saw.

**When it cannot see it.** The row says *Merge it on GitHub, then tell ‹agent›.* and one line why:

| The line says | What to do |
|---|---|
| *The Curator has no GitHub token for this project's repository.* | **Add it in Setup**: it opens the right row of GitHub access |
| *GitHub does not show this repository to the saved GitHub token.* | **Fix in Setup**: add the repository to the token, or replace it |
| *The Curator does not know this project's GitHub repository: the project's folder is not set on this computer.* | Set the project's folder in Setup |

Until then, after you merged press **Copy the text for ‹agent›** and paste it into the agent that plans. *GitHub did not answer just now* means it asks again when you come back to the window.

### Reviews: asked, approved, and "reviewed an earlier state"

**What it is.** The agent that plans gives each task a reviewer, an agent from another AI company. The task says what the app really knows about that review.

| The task says | What it means | What you do |
|---|---|---|
| *Codex is asked to review* | A reviewer is named, but has not reported yet | Say `continue` in that agent |
| *Codex approved it* | The reviewer read the work and approved it | The change can be merged |
| *Codex asks for changes* | The reviewer wants changes | The builder fixes them; its next report starts a new round |
| *Codex reviewed an earlier state* | The builder reported again after the review: the review does not cover what is there now | Ask for a new review before a merge: say `continue` in the reviewer |

**Why a review can be outdated.** The reviewer names the builder's report it read. If the builder saves a newer report after that, the review is about an older state. A review that names a commit is also outdated when GitHub shows a newer commit.

**Who counts.** Only the agent the plan names as reviewer, never the agent that built the task. In a Team project only the person named as reviewer, with the agent that person accepted the review with. The team sees the result, the time and the commit, never the reviewer's note.

### New, rename and delete a project

**What it is.** A **project** is a notebook your agents share. It lives in a **domain** (a wiki), but your agents can read other domains too.

**Make a new one**

1. **Agents' brain** on the rail → **+ New project** at the top of the list.
2. Type a name (small letters, digits and dashes). The line under it says *Will be created as "…"*.
3. The domain under it is filled in. It only says where the project is stored.
4. Press **Create project**. You land on its page; the brief and the documents can wait.

**Rename one**

1. Find the small **···** menu: at the right end of the project's row in Agents' brain (it shows when you point at the row, and always on the open project), beside the name on its page, or in the wide Setup's map.
2. **Rename…**. Type the **New name**. The line under it helps: *It will be called "…"*, or *This is its name now.*
3. Press **Rename**.

**What happens:** its handoffs, documents and settings come along. An agent that still uses the old name opens it too, and your other computers get the new name with their next backup. The project's code folder may still say the old name: Setup shows that under the project as *still says the old name · agents still find it* (an update, never "another project"), with what it would change, and changes it only when you press. One press updates CLAUDE.md, AGENTS.md and the `.curator-project` file together, and Setup then shows **‹project› has changes to commit** with one request for your agent that names all three. The row goes by itself once git says they are committed and pushed (**They're committed** asks git again at once).

**Delete one**

1. **···** → **Delete…**.
2. Read **What happens**: its brief, documents and every agent's handoffs and history go to the Trash. The wiki pages of the domain are not touched. Its code folder is not touched either: The Curator's section in CLAUDE.md and AGENTS.md and the `.curator-project` file stay there. With Backup on, your next backup removes it from GitHub too, and your other computers then remove it.
3. Type the project's name to confirm, then **Delete project**.
4. The message after it names the folder and what is still in it. Remove those lines there, or use **Undo** in **Setup › Recent changes** while it is offered. Setup and Home say nothing more about a deleted project, and Setup never writes in its folder.

**Bring it back:** **Settings › Trash › Restore**. Its folder on this computer comes back with it. A new project made later under the same name starts with no folder: choose it in Setup.

**Two projects, one folder.** Choosing a folder another project already uses says so first (*‹project› already uses this folder…*); choose it again to use it for both. If that other project is deleted on this computer later, Setup can mark the folder as this one with one press, after a preview.

**When it did not work.**

| You see | Why |
|---|---|
| *This is the domain's own project. It is renamed or deleted with its domain, in Your brain.* | Each domain has one project of its own name |
| *This is a read-only copy of a Shared Brain, so its projects are not changed here.* | Change it where it comes from |
| *This domain already has a project called "…"* | Choose another name |
| A Team project asks you to leave or stop it first | A live Team project keeps its name; Setup › the project › **Work with other people** |

### Hide an agent harness you don't use, step by step

**What it is.** The Curator lists every agent harness it finds on this computer. One you never use can be hidden here.

**Steps**

1. Open **Setup**, then the agent's line under **Agents**.
2. At the end of its page press **I don't use this one**. The button is there only when nothing would be lost: it has no settings entry of The Curator's, no open connection, no task, and no use here in the last 14 days.
3. It is no longer listed or counted on this computer.

**Get it back.** The line **Hidden on this computer**, at the end of Setup's agents, lists the hidden ones, each with **Show again**. One also shows again by itself when you connect it or use it here.

**When it did not work.**

| You see | What to do |
|---|---|
| *It is connected on this computer. Remove it from The Curator first.* | **Remove from this computer…** on its page ([§5b](#remove-from-this-computer-v4180)) |
| *It is using The Curator right now, so it stays in the list.* | Quit that harness, then try again |
| *It has a task on one of your projects, so it stays in the list.* | Give the task to another agent first |
| *It used The Curator here in the last 14 days, so it stays in the list.* | It is in use: keep it |

### Another copy of a project, step by step

**What it is.** *Another copy of ‹project› is on this computer* means The Curator found a second folder holding the same project's code (a second checkout of the same repository).

**Steps**

1. Press **Fix in Setup** on the row (or the word **Needs you**).
2. Setup asks **Which one is ‹project›'s folder?** and shows both: the one set now (**Keep this folder**) and the other one (**Use this folder**).
3. Press the button of the right one.

**What you see when it worked.** *‹project›'s folder is … The other copy stays where it is; you are not asked about it again.* The count in Setup falls by one. If the other copy is gone by then: *There is no other copy of ‹project› on this computer any more.*

**Good to know.** Nothing is moved or deleted; The Curator only records which folder is the project's. A copy that appears later asks once more. Two spellings of the same folder (for example `projects` and `Projects` on a Mac, which does not tell capitals apart) are one folder, never "another copy".

### Which skill is old, and how to update it

**What it is.** A **skill** is a short instruction file that teaches an agent how to use The Curator. There are two: `my-curator` (how to use your brain) and `curator-continuity` (how to continue from a handoff). Each version of The Curator ships its own.

**What you see.** **Update available** beside an agent, and on its card: *Its skill my-curator is from an earlier version of The Curator. It still works.*, followed by one sentence on what is new.

**Most agent harnesses:** press **Update…** on the card, read what changes, press **Update**. A copy that you changed yourself is never replaced.

**The Claude app** keeps its skills in your Claude account, so you upload them yourself. The card shows three steps:

1. Press **Download my-curator.zip** (and/or **Download curator-continuity.zip**: only the old ones are offered). One press, one file.
2. In the Claude app open **Customize › Skills › Upload a skill** and choose the file. It replaces the one that is there.
3. Come back and press **Check again**.

When this computer still sees the old one: *The Claude app may need a while, or a restart, to bring the new one here. Nothing is wrong meanwhile.*

### A Team project, from the first day

**What it is.** A **Team project** is one list of tasks for several people who trust each other, each with their own agents, on their own computers and their own AI plans. It runs through a private GitHub repository.

**What you need.** Each person: The Curator 4.19 or later, a GitHub account, and at least one connected agent. The person who starts it: a project on which one of their agents has saved once.

**Start it (the owner)**

1. **Setup** → the project → under **Optional**, **Work with other people**.
2. Choose people you already share a Shared Brain with, or **New people**.
3. For new people: **Create a repository on GitHub** (private, empty; best in a free GitHub organization), paste its address, **Continue**. Then the token step: **Create the token on GitHub**, pick that repository, paste, **Check and continue**.
4. Read what the team sees, then **Start the Team project**.
5. Give each person access on GitHub (the button opens the right page; in an organization they need the role **Write**).
6. **Copy the invitation** and send it. It holds no password.

**Join it (everybody else)**

1. Accept GitHub's invitation (an email from GitHub).
2. **Setup** → **More, when you need it** → **Join a Team project**. Paste the invitation, **Continue**.
3. The token step: **Create the token on GitHub**, pick the team's repository, paste.
4. Check the name and what is shared, then **Join the project**. Joining starts no work.

**A task, from offer to done**

1. The agent that plans gives a task to you. Home and the project show **Read the task…**.
2. Read it, choose which of your agents does it, press **Accept**, or **Decline**.
3. Say `continue` in that agent. It works on your computer, on your AI plan.
4. The others see the new state and a short handoff within a few minutes while The Curator is open on both sides.
5. Can't go on? Open the task and **Give ‹task› back**.

**What the team sees and never sees**

| The team sees | Stays with you |
|---|---|
| The goal, decisions and tasks; who does each, its note, its pull request, how far it is; a short handoff per task (you can switch it off); a review's result, time and commit; your name, GitHub account, agents and computer names | Your brief, full handoffs, wiki pages, conversations, keys and tokens |

**Read it yourself:** Setup › the project › **Work with other people** › **Everything that was sent**.

**When it did not work.**

| You see | What to do |
|---|---|
| *GitHub does not let you into the team's folder.* | Accept the email invitation; or **Copy a message to ask for access**. In an organization an owner may have to approve the token. Then **Try again** |
| *GitHub did not accept your GitHub token for the team's folder.* | Replace it in [GitHub access](#github-access-step-by-step) |
| *The GitHub token on this computer belongs to another person than the one who joined.* | Use a token of your own GitHub account |
| *This computer needs your GitHub token to take part in the …* | On your second computer: **Add the GitHub token** of the same account, or **Not on this computer** |
| *Everyone on the internet could read the team's folder, so nothing is sent.* | Make the repository private on GitHub |

More: [Several people, a Team project](multi-harness-guide.md#situation-3-several-people-a-team-project).

---

## 5d. Step by step: what is new in v4.21.0

This chapter lists each new thing of version 4.21.0, with the steps or the place where they are taught in full. You can read one part alone.

In this chapter:
[Your brain on your phone](#your-brain-on-your-phone-and-on-the-web) ·
[Claude Code in the terminal](#claude-code-in-the-terminal-is-its-own-agent-harness) ·
[Rename or delete a project with a code folder](#rename-or-delete-a-project-that-has-a-code-folder) ·
[Home's new order and its map](#homes-new-order-and-its-map) ·
[The Agent harnesses tab](#the-agent-harnesses-tab-two-sections) ·
[One look for everything you can do](#one-look-for-everything-you-can-do-the-action-chip) ·
[Settings, simpler](#settings-simpler)

### Your brain on your phone and on the web

**What it is.** Claude and ChatGPT on your phone, on claude.ai and on chatgpt.com can now **read** your brain and your projects, through a small server of your own on a free Cloudflare account. **Where:** Setup › Connect your AI agent › **Claude & ChatGPT**. **You need:** Backup connected and backed up once, a free Cloudflare account, about 10 minutes. Every step, with pictures: [§15c Your brain on your phone](#15c-your-brain-on-your-phone-claude--chatgpt).

### Claude Code in the terminal is its own agent harness

**What it is.** Claude Code runs in two places, and each has its own connection to The Curator:
- **the Claude app's Code tab**, part of the Claude app's row; it uses the Claude app's settings;
- **Claude Code (terminal)**, the command-line `claude` (also in VS Code and JetBrains); it keeps its own settings in `~/.claude.json`.

Connecting the Claude app does **not** connect the terminal. Until v4.21.0 the terminal's row said *Connected in the Claude app only*, which read like "connected". It now says plainly **Not connected in the terminal**, with *the Claude app has its own connection, and the terminal needs its own*.

**Steps to connect the terminal:**
1. Open **Setup › Connect your AI agent › Connect an agent harness** and choose **Claude Code (terminal)**. (Setup's list shows the terminal only once it has a connection of its own.)
2. Press **Connect** on its card (or **Connect it for me**). After a preview, Setup runs Claude Code's own command for you (`claude mcp add … --scope user`).
3. Start a new Claude Code session in the terminal and ask it something about The Curator.

**What you see when it worked:** the row says **Connected**, and `claude mcp list` in a terminal lists `my-curator`. The Claude app's settings file is not touched.

**A call named "Claude Code" while the terminal is not connected.** The Claude app's Code tab calls and saves under the same name, *claude-code*. So while the terminal has no connection of its own and the Claude app has one, such a call or save is the Claude app's, not the terminal's: Setup does not list the terminal for it, never says *Connected · entry not found* or *lost its connection* for it, and a project never reads it as ready. Its card shows the call quietly, without a ✓: *A call named Claude Code, 4 days ago*. Pro adds why.

### Rename or delete a project that has a code folder

**What it is.** Renaming or deleting a project now leaves nothing confusing behind in Setup or on Home.
- **Rename:** the project's code folder may still say the old name. Setup shows it as an update, *still says the old name · agents still find it*, and one press updates CLAUDE.md, AGENTS.md and `.curator-project` together. Then **‹project› has changes to commit** stays only until git says those files are committed and pushed.
- **Delete:** a deleted project has no Setup, no Home row and no *has changes to commit* any more. The Curator never writes in its folder again. The message after **Delete project** names the folder and what The Curator's files left there, so you can remove them (or **Undo** in Setup › Recent changes while it is offered). **Restore** in Settings › Trash brings the folder back with the project; a new project of the same name starts with no folder.

The steps: [New, rename and delete a project](#new-rename-and-delete-a-project).

### Home's new order and its map

**What it is.** Home now reads from the top: **Needs you** (red, then amber), **Who is working where**, **Activity** (Pro), a new map **How your knowledge moves**, the three brain cards, and **When you have time**.

The map shows where your knowledge goes, in three places: **this computer** (your agent harnesses reach your brain through My Curator), **your GitHub** (Backup and your Shared Brains) and **elsewhere** (your other computers, your team, Claude & ChatGPT). Each place is a door: press it to go there, or to the Setup step that sets it up. Who is working where shows at most four agent harnesses and two other computers, and names the rest on one line. Every detail: [§7d Home](#home--what-needs-me-anywhere).

### The Agent harnesses tab: two sections

**What it is.** **Agents' brain › a project › Agent harnesses** now says each fact once, in two sections:
1. **Which agent harness can pick this project up**: one row per harness (Simple: a grid; Pro: a table with *Connected*, *Last read or save*, a column per other computer and *Can continue here*).
2. **Instructions and skills**, in both layouts: each instruction file and each skills folder on this computer once, with who reads it and one state (**Up to date**, **Update available**, **Instructions old**, **Not checked here**).

When a harness needs its skills or its instructions, the press lives on that file or folder row only; the harness row says why with a ◆ word and no second button. Every detail: [§13e](#13e-connecting-an-agent-harness-in-the-app).

### One look for everything you can do: the action chip

**What it is.** Everything you can press to fix or update something now looks the same on every screen: an amber **◆**, the action in a word, and **›**, for example **◆ Set folder ›**, **◆ Update ›**, **◆ Connect ›**, **◆ Add skills ›**. An empty ring now means only *not yet*, never *do this*. An optional update keeps its place: it is drawn as the chip where it has a door, but it is never counted as something that needs you. The **Setup for this project** button wears Setup's own mark from the rail (the gear belongs to Settings). The table of marks and colours: [Buttons and marks — what the look tells you](#buttons--what-the-look-tells-you).

Versions are said as one fact line: *v4.19.0 here · v4.20.0 available*.

### Settings, simpler

**What it is.** Settings keeps its four tabs (**General · AI model & keys · Knowledge folder · Trash**), with less on each: a heading and one card of rows per part, and each tab's explanation behind an ⓘ beside its title. **Verify AI connection** moved to **AI model & keys**, beside your keys. The knowledge folder is one row (path, counts, **Copy**, **Choose folder**). Every row: [§16 Settings](#16-settings).

---

## 6. Starting and quitting

### The Mac app

Open **The Curator** from Applications, or click it in your Dock. It opens in its own
window. **No browser tab opens**, and you do not need one — the interface is the window.

> **There is no `localhost:3333` to bookmark in the app.** It picks a free address on
> your own computer each time it starts, so the number changes between launches. This is
> deliberate: it means the app and a browser install can never fight over the same port.
> Everything you need is inside the window.

| You do… | What happens |
|---|---|
| Close the window (red button or `⌘W`) | The window **hides**; the app keeps running, and anything in flight keeps going. |
| Click the Dock icon again | The same window comes back — hidden, minimised or closed, it is restored. Nothing restarts. |
| Open The Curator a second time | It refuses, with *"The Curator is already running"*, and brings the existing window forward instead. One copy, one wiki. |
| Quit (`⌘Q`, or Dock icon → **Quit**) | The app **checks whether anything is writing to your wiki first** — see below. |
| Reboot your computer | The app is gone; open it again from the Dock or Applications. |

**Quitting asks first when it matters.** If adding a source, a compile or an update is in
flight, the app does not just exit. You get a dialog headed **"Quit now?"** with two
buttons — **Keep working** and **Quit anyway** — and a line naming what is running, for
example *"A write to your wiki is in progress. Quitting now can lose work you have paid
for."* **Keep working** is the highlighted default.

You get the same question, worded differently, if the app *cannot tell* whether
something is running. That is on purpose: the app never assumes it is safe to quit
during a paid, multi-minute write just because a check came back unclear.

> The window remembers its size and position between launches.

> **The app can also live in your menu bar.** Optional, off by default, and switched on in
> **Settings → General → Menu bar icon**: a small icon that shows what needs you, who is working
> where and when your computers and team were last heard from, without you opening the window. See [§6b](#6b-the-menu-bar-icon-mac-app). Turning it on does
> not change any of the quit behaviour above: **Quit** in the menu bar runs the same
> work-in-progress check that ⌘Q does.

### The Windows app

Open **The Curator** from the Start menu or the Desktop. Like the Mac app it opens in its own window on a free address of its own, and only one copy runs at a time.

| You do… | Tray icon **off** (the default) | Tray icon **on** |
|---|---|---|
| Close the window (**X**) | The app **quits**, and asks first (**Quit now?**) if a write is in progress; **Keep working** keeps the window open | The window **hides**; the app keeps running in the tray |
| **Left-click** the tray icon | Nothing | The **popover**: a small panel above the clock with the same three answers as the Mac menu bar icon ([§6b](#6b-the-menu-bar-icon-mac-app)); **Open The Curator** in it brings the window back |
| **Right-click** the tray icon | Nothing | The classic Windows tray menu, with the same rows |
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

It is a **local web app** — a small Express server runs on your computer and renders the UI inside whichever browser you have open. Four things to know:

| You do… | What happens |
|---|---|
| Close the browser tab | The server **keeps running** in the background, idling at near-zero CPU. Nothing is lost. |
| Click the Dock icon again (Mac) | The browser tab reopens and reconnects to the already-running server. Fast — there is no restart. |
| Right-click Dock icon → **Quit** (Mac) | The server actually stops. Use this when you want the process gone. |
| Double-click **Stop The Curator** (Windows) | The server stops. |
| Press `Ctrl + C` in the terminal (manual mode) | The server stops. |
| Reboot your computer | The server is gone; relaunch it (Dock click or `node src/server.js`). |

> **There is no "Stop server" button in the UI.** It was deliberately removed in v2.1 because AppleScript's reopen handler is broken on modern macOS. Use the Dock right-click menu instead.

> ⚠️ **Quitting the browser install does not warn you about work in progress.** That check exists only in the Mac app. So if you add a 200-page PDF here, **don't quit until you see the success banner** — the adding stream lives inside the server process, and killing it mid-run loses the rest of a document you have already paid to have read.

---

## 6b. The menu bar icon (Mac app)

*Mac app, and the Windows app as a **tray icon**. The browser install has no menu bar presence: the setting is still shown there, and says so.*

<a id="the-one-question-it-answers"></a><a id="what-you-see-when-you-click-it--layout-a-v3740"></a><a id="how-to-read-a-row"></a><a id="the-freshness-mark"></a><a id="what-a-row-can-do"></a><a id="reading-the-save-pulse"></a><a id="the-knowledge-fold"></a><a id="ways-to-use-it"></a><a id="scenario-1--two-agent-tools-on-one-computer"></a><a id="scenario-2--two-or-three-computers-one-private-github-repo"></a><a id="scenario-3--running-low-on-context"></a><a id="scenario-4--have-we-actually-been-saving-or-did-the-habit-quietly-die"></a><a id="scenarios-this-does-not-serve"></a><a id="automatic-sync-is-not-built"></a>

The widget answers three questions without opening the window. It is **off by default** and it **reads, never writes**: nothing in it saves, backs up or changes a file.

| Section | What it says | Where a press goes |
|---|---|---|
| **Needs you** | The same rows as Home's **Needs you**, in Home's words: at most three, then *N more in Home* | The place that solves it |
| **Who is working where** | Agents that saved or read in the last 24 hours, here and on your other computers, and other people's agents in a [Team project](#13g-team-projects-working-with-other-people-v4190): at most five, then *N more in Home* | The project |
| **Last heard from** | When your computers were last heard from (*Your computers are kept in step · checked 1 min ago*, or the time of each computer's last backup while they are not kept in step) and, with a Team project, each person's last update. Hidden with one computer and no team | The project, or Setup's **Keep your computers in step** while it is off |

Then **Open The Curator** and **Quit The Curator**. **Quit** runs the same check as ⌘Q (or **Exit** on Windows): it asks first when an add, a compile or an update is running. Every row is one level and one press: no submenus.

```mermaid
flowchart LR
    A["Your agents save,<br/>the app's own check<br/>brings or sends something"] --> B["The widget reads once<br/>(at most every 30 seconds)"]
    H["You open Home"] --> B
    B --> C["Three answers<br/>Needs you · Who is working where · Last heard from"]
    C --> D["A dot on the icon<br/>when something needs you"]
```

- <a id="turning-it-on"></a>**Turning it on.** **Settings › General › Menu bar icon** (on Windows **Tray icon**), in the Appearance card. It takes effect at once. The checkbox *Hide the Dock icon while it is showing* (taskbar button on Windows) is remembered but does not hide anything yet: the macOS call that would is not safe to use untested.
- <a id="the-icon-itself"></a>**The icon.** A small mark; a dot on it means something needs you. There is no count, no animation and no text beside it.
- <a id="what-it-costs-to-leave-on"></a>**What it costs.** Off, nothing: no icon, no timer, no read. On, it has no timer, no file watch and no request of its own. It reads when you open it, when you have just read Home, and when the app's own check (the one that keeps your computers in step) brought or sent something, at most once every 30 seconds. It never asks GitHub. A quiet check, and a window that is hidden, cause no read.
- **What can be late.** A question from an agent on this computer while **Keep your computers in step** is off, and things that are not about tasks, such as a failed backup, can wait until you open the widget or the app. A reading that could not be completed says so, with its time, instead of saying *Nothing needs you*.
- **Windows.** A left click opens a small panel above the clock (the popover) with the same rows; a right click shows the same rows as a native menu. Arrow keys and Enter move through it (Win+B reaches the icon); Esc closes it. If the panel cannot open, the click opens the native menu.
- **Mac.** The same rows as a native menu; its colours follow the system appearance, not the app's theme.

<a id="what-is-not-finished-and-what-has-never-been-seen"></a>**Not tested.** The widget has not been run in the real Mac app or on a real Windows computer: its rows, order and wording are covered by suites against the same reading Home uses, and its painting by suites that draw them without Electron. The first real launch is the first real test. The Windows popover, at 125 and 150 % scaling and with a screen reader, has never been seen.

<a id="if-the-icon-does-not-appear"></a>**If the icon does not appear.** Three things can hide a new menu bar icon, and macOS gives an app no way to tell which: it may sit behind the notch on a narrow screen (quit another menu bar app and look again); a menu bar organiser such as Bartender or Ice may have filed it away; or the *menu bar items* permission in System Settings › Privacy & Security may withhold it. On Windows, the icon may be under the **^** arrow beside the clock: drag it onto the taskbar.

---

## 7. Finding your way around

**In the Mac app and the Windows app**, the interface is simply the window: there is nothing to open.

**In the browser install**, with the server running, open your web browser (Chrome, Safari, Firefox: any browser works) and go to:

```
http://localhost:3333
```

> `localhost:3333` means "a web page running on your own computer, on port 3333". It only works while the server is running, and nobody else on the internet can reach it.

> **Everything from here to the end of this guide is the same in all of them**: same rail, same pages, same buttons. The few places where an install differs say so, for example [Version and updates](#version-and-updates) and [Knowledge folder](#knowledge-folder--where-your-domains-live).

### The layout

The screen has three columns: a narrow **icon rail down the left edge**, a **sidebar** beside it that changes with the page, and the **main column**. Home, Team's brain, Backup and Settings have no sidebar.

```
 (mark)             goes Home
 Home               what needs me, anywhere?
 Your brain         your domains: what is in them, are they healthy, add to them
 Team's brain       your Shared Brains: what you send, what you get, who wrote it
 Agents' brain      your projects: the notebook your agents share
 ───
 Setup · Backup · Pro · light / dark · Settings
```

| On the rail | What it is for |
|---|---|
| **Home** (the mark at the top goes there too) | **Needs you**: one list across everything, each row with one button; then Who is working where and how your knowledge moves. A first launch opens here. See [§7d](#7d-home-and-teams-brain) |
| **Your brain** | Your domains: the pages, adding sources, Health. See [§10](#10-manage-your-domains) |
| **Team's brain** | Your **Shared Brains**: one list, and one page for each. See [§7d](#7d-home-and-teams-brain) |
| **Agents' brain** | Your projects: where the work stands, which agents can go on, and what they read first. See [below](#project-context--what-the-screen-shows) |
| **Setup** | A panel on the right that connects and repairs things on this computer. The number under it is what is left. See [§5](#5-first-run--the-setup-panel) |
| **Backup** | Your private copy on GitHub, and the way to your other computers. A number on it counts what waits. See [§15](#15-backup-across-computers) |
| **Pro** | The switch between the simple layout and every detail. It is free and never hides a warning, a cost or a task. See [§7c](#7c-simple-and-pro) |
| **Sun / moon** | The light or the dark theme. Also in **Settings › General**, beside the **text size** (four steps, for the whole app) |
| **Settings** | Four tabs: **General**, **AI model & keys**, **Knowledge folder**, **Trash**. See [§16](#16-settings) |

**Ask is a button, not a place on the rail.** Home has **Ask** and **Add a source**; a domain's page has **Ask ‹domain›**; Team's brain has **Ask a Shared Brain**. All open the same Ask, which answers from **one wiki at a time**: you pick which in the question box. Your earlier conversations are in Ask's own list. See [§9](#9-ask-your-brain).

### On a narrow window *(v3.76.0)*

| Window width | What changes |
|---|---|
| **1404 px and wider** | Nothing: an open **Setup** panel stands beside the page |
| **1100 to 1403 px** | On a page with a sidebar, **Setup** lies over the right edge instead of beside it. Close it with its ×, or press **Wide panel** for Setup across the whole window |
| **800 to 1099 px** | The same, and the sidebar is a little narrower |
| **Under 800 px** | The sidebar folds away. A **Sidebar** button at the top of the rail slides it out over the page; it closes when you pick something, click beside it, press **Esc** or press the button again |
| **Under 600 px** (a phone) | The rail becomes a **top bar**: a menu button, the name of the place you are in, and **Sidebar**. The menu opens every place; a small ◆ on it says that something needs you |

No screen scrolls sideways at any of these widths. The **Mac app** window cannot be narrower than **960 px**, so the last two rows are for a browser.

### Which screen you land on

The first launch opens on **Home**. After that, The Curator opens where you left off, in each browser separately. If a screen failed to load last time, or no longer exists after an update, you get Home instead.

### Moving between places *(v4.5.1)*

Press a place on the rail and it opens at once with what it last knew; news is checked in the background and redrawn in place. Your brain, Agents' brain, Backup and Settings come back where you had scrolled to; Ask opens at the newest message. If your system asks for **reduced motion**, there is no fade.

If you typed something into a panel that is still open and press another place, the app first asks **Discard what you typed?** **Keep editing** stays, **Discard and go** leaves.

<a id="what-changed-in-v3640-and-why"></a><a id="what-changed-in-v3490-and-why"></a>
### Four things are not rail destinations

- **Reading a page** happens in a panel that slides over the page: press a citation in an answer, or a page in a list. **Esc**, the ✕ or a click beside it closes it. See [§11](#11-read-a-wiki-page).
- **Health** is a tab of each domain's page, because a problem always belongs to one wiki. See [§17](#17-wiki-health).
- **Adding a source** is the **Add** tab of each domain's page, and the button **Add a source** on Home. See [§8](#8-add-a-source).
- **Ask**: see above.

### How help works in the app

A small **ⓘ** sits after a title. Click it to open a short explanation; click again or press **Esc** to close it. Inside: one plain sentence, sometimes a small picture or table, up to three short points, and a card at the foot that opens the right section of this guide in your browser.

**Nothing you need is hidden behind it.** Warnings, what something costs, refusals, errors and the result of what you just pressed are always on the page itself. A short confirmation of something that worked (a copy, for example) may appear in the bottom-right corner and close by itself; a warning, a cost or a failure never does.

### Buttons — what the look tells you

The look says what kind of press it is, the same on every screen:

| Look | What it means | Example |
|---|---|---|
| **Filled violet** | *The* step in front of you. At most one in a card, row or panel | **Choose files…**, **Connect**, **Copy "continue" prompt** |
| **Outlined** | Every other real action | **Check for updates**, **Change who plans**, **Check again** |
| **Plain text, no box** | Reversible or dismissive | **Cancel**, **Close** |
| **Violet with a ✦ and a price** | This one makes a paid AI call, and the estimate is on the button | **Add 2 to the wiki**, **Save to wiki** |
| **Red** | Deletes or removes something. Filled red appears only where you confirm it | **Delete…**, **Delete domain** |

| **◆ action ›** in amber *(v4.21.0)* | Something you can do to fix or update a thing. The word is the action | **◆ Set folder ›**, **◆ Update ›**, **◆ Connect ›**, **◆ Add skills ›** |

The mouse pointer turns into a **hand** over anything you can press, and into **not allowed** over a control you cannot use right now.

**The marks beside a state** mean the same on every screen *(v4.21.0)*. Colour is used only for these states, and for each brain's own colour:

| Mark | Colour | Means | Example |
|---|---|---|---|
| ✓ filled disc | green | it holds | *Up to date*, *Can continue*, *Connected* |
| ◆ diamond (and every action chip) | amber | something you can do | *Needs you*, **◆ Update ›** |
| ○ empty ring | grey | not yet: nothing happened, nothing asked of you | *Not set up*, *Not yet* |
| dashed ring, or ? ring | grey | it cannot be told from here | *Not checked here*, *Can't be seen from here* |
| ✕ square | red | failed or refused | *Failed* |
| turning arc | colour of work | working right now | *Checking…* |
| ● small dot | quiet | there, nothing wrong | *Waiting* |
| ↑ ring or i ring | grey | a fact, with nothing to press | an update with no door |

An optional update is drawn as the action chip where you can press it, but it is never counted as **Needs you**.

<a id="where-did-that-tab-go"></a><a id="the-previous-interface-is-gone-as-of-v3410"></a>
**Coming from a version before v3.64.0?** Add, Pages and Health of one domain are on that domain's page in **Your brain**; Shared Brains are in **Team's brain**; Ask and Add are also buttons on Home; Setup, Backup and Settings are at the bottom of the rail. The old interface at `/old` was removed in v3.41.0.

### Project context — what the screen shows

> **A project is a notebook your agent harnesses share: they read it when they start, and write in
> it when they stop.** An **agent harness** is the app an AI agent runs in: Claude Code, the Claude app, Codex, Antigravity, OpenCode and the like.

Open **Agents' brain** and pick a project in the sidebar. The page has a header and **three tabs, the same in Simple and in Pro**:

| Tab | The question it answers |
|---|---|
| **Handoffs** | Where does the work stand, who can go on, and does anything need me? |
| **Agent harnesses** | Where is each agent connected, and what is missing? |
| **What they read** | What does every agent read when it starts? |

While one agent plans the work, the first tab is called **Tasks** ([what you see then](multi-harness-guide.md#what-you-see)). When you open it or come back to the window, the app asks GitHub whether a pull request that waits for a merge was merged, and shows it. How to work with several agents, several computers or other people is in its own guide: [One project, several AI agents](multi-harness-guide.md).

**Three words.** A **save** is one write by an agent. A **handoff** is what a save leaves for the next agent. The **latest handoff** of each agent harness on each computer is kept in full; an older save keeps only its headline.

```text
Agents' brain / Projects                                   [Setup for this project]
exhibit-site ⓘ
Claude Code and Codex can continue from Claude Code's handoff of 8 min ago.
This computer: Studio Mac · Rename · 2 computers

 Handoffs ◆1     Agent harnesses 3     What they read
────────────────────────────────────────────────────────────────────────────────
NEEDS YOU
  Antigravity has 1 of the 2 Curator skills                    [Fix in Setup]  ›
LATEST HANDOFF ⓘ
  Claude Code · Studio Mac · 8 min ago      WHO CAN CONTINUE ON THIS COMPUTER
  First column steps on the Studio Mac  ──►   Claude Code    ✓ Can continue  ›
  2 next steps · 1 open question        ──►   Antigravity    ◆ 1 of 2 skills ›
  [Copy "continue" prompt]
HOW IT TRAVELS          this computer ── GitHub ── your other computer
HANDOFFS · LAST 7 DAYS ⓘ
  Studio Mac      ●──●────●●──────◉ now       (press a dot to open that save)
  Travel MacBook  ──●─────────●────
Earlier work (3)                                                              ›
Every save                                                                    ›
```

#### The header

The project's name with **ⓘ**; one sentence saying whose handoff is the newest and which agent harnesses on this computer can continue from it; this computer's name (**Rename**); and one button, **Setup for this project**. It opens [Setup](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do) beside the page at this project: its folder, instruction files, agents, **Orchestrate this project** and **Work with other people**. The page itself never connects or repairs anything: pages show, Setup does.

#### The picture at a glance

Each tab has one picture: the **saves timeline** on Handoffs, the **grid** (a table in Pro) on Agent harnesses, and **What they read at the start** on What they read.

On the timeline each save is a dot, one lane per computer; saves close together are one dot (*"N saves"*), and the ringed dot is the latest handoff. **Press a dot to open that save.** Pro adds **7 days · 30 days · All**, one lane per agent harness on each computer, and saves per day.

<a id="the-needs-you-band"></a>

#### Needs you — the one home of needs-you items

At the top of the **Handoffs** tab, one row per problem: what is wrong as the title (*"Antigravity doesn't know this project"*), one line of detail, one button, and usually a **›** with more. The button is almost always **Fix in Setup**; for a newer handoff that waits on GitHub it is **Back up now**. The number on the tab counts these rows. ◆ and amber always mean *this needs you*, nothing else.

| Word beside an agent harness | What it means |
|---|---|
| **Can continue** | Nothing to do: it has read or saved this project on this computer |
| **Ready to start** | Nothing is missing, it has just not opened this project here yet. Say "continue" in it |
| **Not connected** | It cannot reach The Curator from this computer. Amber only when it works on this project here |
| **No skills** · **1 of 2 skills** | One or both Curator skills are missing on this computer |
| **No instructions** · **Instructions old** | The project's instruction file has no Curator section, or one that no longer works |
| **Saves under another name** | Its save went under another name, so it starts blank next time |
| **Wrong project** · **Instructions cut off** | The file names another project, or the section stands too far down to be read |
| **Lost its connection** | Its settings entry is gone and it has not called for 3 days. **Reconnect** is in Setup |
| **Connected · entry not found** | Not a need. It works from here, but The Curator cannot find its settings entry |
| **Folder not set** | Not a need. This project's folder is not set on this computer; a quiet line offers the door to Setup. The project's row says it once, beside where it is: *Project folder · on ‹computer› · Folder not set* |
| **Update available** | Never a need: older skills or an older instruction section still work |

**A word with a fix is its own press** *(v4.20.0)*: a word such as **Not connected**, **Lost its connection**, **1 of 2 skills**, **Instructions old**, **Update available**, **Folder not set**, **Not committed yet** or **Not pushed yet**, in the table, on a file, in a drawer or on Home's project cards, has a border and opens Setup at the step that fixes it, for that one agent harness. No separate **Fix in Setup** or **Update…** button stands beside it any more; a row in **Needs you** keeps its one button. A plain word (**Can continue**, **Ready to start**) is a fact and opens nothing.

**Another copy of ‹project› is on this computer** *(v4.20.0)* means a second checkout of the same repository was found. **Fix in Setup** asks one question: which of them is the project's folder. **Keep this folder** is an answer too. Once you choose, the copies that are there now are remembered on this computer and never asked about again; only a copy that appears later asks once more. Two spellings of one folder (for example `~/projects/app` and `~/Projects/app` on a Mac, which is not case-sensitive) are one folder, never "another copy". The need counts in Setup's **N left** until it is answered.

The full list of states is in [§5b](#which-harnesses-count-on-a-project-v4180). A save that *another* computer made under another name is that computer's matter: here it is a plain notice. A need you put aside on Home (**Not now · back in 3 days**) stays visible here in grey.

**When nothing needs you**, **Copy "continue" prompt** is the page's one main button.

#### The tabs

| Tab | Simple | Pro adds |
|---|---|---|
| **Handoffs** | **Needs you** · **Latest handoff** with **Who can continue on this computer** · **How it travels** · the timeline · **Earlier work (N)** · **Every save** | The time range, a lane for each agent harness, saves per day, the name each save went under |
| **Agent harnesses** | The grid: agent harness × computer, then **Instructions and skills** (the instruction files and the skills folders, each once) | A table **instead of** the grid (connected, last read or save, each other computer, Can continue here); the same **Instructions and skills** list |
| **What they read** | The picture in words, then **Brief**, **Plan** (while one agent plans), **Foundations**, **Your brain and Team's brain** | The same in tokens, and buttons that redraw the picture for another context window size |

#### The sidebar marks

**+ New project** is at the top; it asks only for a name and a domain, then **Create project**. Under it, **Agent harnesses** (*this computer*) lists every agent on this computer, also those that work on no project. Then your projects, in two groups: **Active · last 24 h** and **Idle**. Each row has the project's name, who saved last and when, and Setup's one word for it: **Ready**, **Needs you**, **Update available**, **Not committed yet**, **Not pushed yet** or **Folder not set**. A word that asks for something is its own press: it opens Setup at the step that solves it ([one word per state](#5-first-run--the-setup-panel)). Pro adds **Filter projects…**. To **rename or delete** a project, use its small **···** menu: at the right end of its row (it shows when you point at the row, and always on the open project), or beside its name on its page ([§10](#projects-inside-a-domain)).

<a id="status-markers"></a>

#### The drawer — one reader on the right

Details open in a panel on the right, the same one that opens a wiki page. It has a title, the state with one line, the details, and its buttons at the foot, which stay on screen while you scroll. **Esc**, **✕**, **Close** or a click beside it closes it.

| It opens from | What is in it | Its buttons |
|---|---|---|
| An agent harness's name or **›** | What is in place and what is missing: **Connection**, **Skills**, **Instructions**, **Last read or save**, and what it saved on your other computers. Pro adds the facts (folder, saves in 7 days, hooks) | **Fix in Setup** when something is missing; else **Open this project in ‹harness›** or **Show the file** |
| The instruction files | Each file, who reads it, and its state (*current*, *current + your edits*, *old instructions*, *missing*), with your own edits or what changed folded under it; the project's folder | **Show the file**, **Fix in Setup** |
| **Latest handoff** | The whole handoff | **Copy "continue" prompt**, **Delete this handoff and its Save history…** |
| A dot or a row of **Every save** | Who, where and when. The full text only if it is still kept | **Open the latest handoff**; delete, if it is kept |
| **Earlier work (N)** | The latest handoff of earlier work, by agent harness, each kept in full | Each opens |
| **Brief**, **Foundations**, **Your brain and Team's brain**, **Change window or budget…** | See [What they read](#what-they-read--what-every-agent-reads-first) | |

If your own edits in an instruction file say "not" or "never", one line says so outside the fold, with **Show your edits**: an edit such as "never save" would be obeyed.

**The page shows; it does not write for your agents.** Yours to change here are the **brief**, the **foundations** and when they are read, the **brains** a project searches, and the window and reading budget. Agents write the handoffs. You can delete a handoff but not edit it.

<a id="connect-an-agent--one-flow"></a>
#### Connect an agent harness — one flow

Connecting is Setup's job: **Setup for this project**, or **Fix in Setup** where something is missing. The steps are in [§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do), once.

<a id="connect-a-chat-app-your-brain"></a>
#### Connect an AI app (Your brain)

An **AI app** is an app you use your brain in: the Claude app, ChatGPT, Codex and others. At the foot of Your brain's sidebar, **Use your brain in AI apps** has two rows. Each is one press:

- **On this computer** names the apps that are connected here, or says *None yet*. It opens **Connect an AI app** in Setup.
- **On your phone and the web** is **Claude & ChatGPT**, with its state. It opens its own steps ([§15c](#15c-your-brain-on-your-phone-claude--chatgpt)). It is optional: *Not set up* asks nothing of you.

To connect an app on this computer:

1. Press **On this computer**. The page asks **Which app?** The Claude app and **Knowledge** are already picked. A connected app says *connected*, the same as Setup's own list; one that is only on this computer says *installed*.
2. Pick your app. **Another app** gives you a prompt to paste into an app that is not in the list. **Claude & ChatGPT** in the list leads to the phone and web steps.
3. Under **What for?** keep **Knowledge** to ask and add to your brain. **Build a project** and **Join a team** work here too.
4. Press **Continue**, read what changes, and connect. For the Claude app, the `my-curator` skill is an upload to your Claude account; The Curator can check it only when that account keeps a copy on this computer.
5. Ask the app: *"What domains are in my Curator?"* The answer names your domains.

Claude on the web and on your phone cannot start The Curator's MCP server on your computer; they **read** your brain through **Claude & ChatGPT** instead. Opened from Agents' brain or from Setup's **Agents**, the same page says *agent harness*: that is the same app, seen from your projects.

### How to choose the right context

**One sentence: the right context, not all of it.** At the start an agent needs three things: the **brief** (your instructions), the **latest handoff** (where the work stopped) and a few **foundations** marked **Always read**. Everything else stays one request away. **The wiki is never loaded at the start**: it is *searched* when an agent needs it.

| At start | Mark it when… | Example |
|---|---|---|
| **Always read** | An agent should not start work here without it | `conventions.md`, `decisions.md`, `architecture.md` |
| **When needed** | It matters sometimes, and the agent can open it by name | `roadmap.md`, a one-off spec |
| **Hidden** | Keep it, but do not even list it at the start. Name it in the brief's *"Read before you…"* if an agent should still find it | an archived proposal, a large appendix |
| *Leave it in the wiki* | It is knowledge that grows with every source | entities, concepts, summaries |

**A short recipe:**

1. **Mark two or three documents Always read** (**What they read › Foundations**, the picker in each row). That set is what every start pays for.
2. **Pick Standard** as the reading budget (**Change window or budget…**) unless you know you need more.
3. **Read the picture.** With a brief of ≈1.2k tokens, a handoff of ≈2.1k, recent saves and the list ≈0.7k and two documents of ≈12k, the start is **≈16k tokens: 1.6% of a 1M window, 8% of a 200k one**. Aim for well under 10 to 15%. If it is higher, mark fewer documents or choose a smaller budget.

### Start of a session and the context window

**What an agent receives when it starts**, in this order: The Curator's guide, the **brief**, the **plan** (only while [one agent plans](multi-harness-guide.md#let-one-agent-plan-orchestrate)), the **latest handoff**, the headlines of recent saves, the list of the other documents, and the full text of the foundations marked **Always read**, up to the **reading budget**.

**What they read at the start** draws exactly that, measured on the real answer: the size (*words* in Simple, *tokens* in Pro), its share of the context window, and what is left for the work. It is drawn twice: to scale against the window, then enlarged in named parts. It is measured again after every change on the tab. If it does not fit, the page says *"The start does not fit this window."* in both layouts.

**Change window or budget…** has three pickers:

| Picker | What it sets |
|---|---|
| **Context window** | How much the model you use can hold: 200k, 400k or 1M. For **this computer**; 200k until you choose |
| **Reading budget** | Caps only the foundations read at the start. For **this project** |
| **Your agent harness's share** | Your own estimate of what the agent harness puts in the window itself: **Light** ≈20k, **Typical** ≈50k, **Heavy** ≈120k tokens, or **Not set**. Never measured, never added to a measured figure; it only changes the picture (in Claude Code, `/context` shows the real figure) |

| Reading budget | Size | Good for |
|---|---|---|
| **Nothing read at the start** | 0 | Only the list; an agent opens documents by name |
| **Lean** | ≈8.2k tokens (32 KB) | One or two short documents |
| **Standard** *(recommended)* | ≈16.4k (64 KB) | A handful of core documents |
| **Deep** | ≈32.8k (128 KB) | A design held in mind |
| **Large** | ≈65.5k (256 KB) | A big project, on a 1M window |
| **Extra large** | ≈131k (512 KB) | A whole design set, 1M only |
| **Max** | ≈205k (800 KB) | The ceiling, almost never right |

A value saved by an older version that is none of these stays as its own option (*Custom · …*, *Your own · …*). With nothing marked **Always read**, every budget sends the same start. If the marked documents are larger than the budget, whole documents are left out, the last in the list first; the agent is told which, and can still open them by name.

**Fit them to the budget**, in the **Foundations** drawer, proposes which documents to always read. It is a preview (*Now · Proposed · Why*); nothing changes until you press **Apply N changes**.

**Token figures are estimates**: bytes ÷ 4, always shown with "≈". That is usually within about ±20% for English prose, and too low for dense code, JSON or tables.

**A large start arrives in pages.** Claude Code shows a tool's answer of at most ≈25,000 tokens, so `get_project_context` sends whole documents in pages of at most ≈80 KB. Page 1 always has the brief, the handoff and the list; a reply that names a `continuation` is not the whole answer, and the agent must call again until there is none.

#### The word on screen and the word on disk

The names on disk and in the MCP tools never change when a word on screen does. They are the public format ([the on-disk spec](spec/working-state-v1.md)).

| On screen | On disk | In an MCP tool |
|---|---|---|
| **Project** | `domains/<domain>/state/<project>/` | the `project` argument |
| **Handoff** · **Latest handoff** | `<project>/<scope>/<machine>/current.md` | the `current` field |
| **Saved under** *(Pro)*; older texts say *work-stream* | the `<scope>/` folder | the `scope` argument |
| **Save** · **Save history** · **Every save** | one line in, or all of, `journal.jsonl` | one `save_working_state` call · the `journal` field |
| **Agent harness** | the `harness` field of a save | the `harness` argument |
| **Brief** | `<project>/project.md` | `save_project_brief`, the `brief` field |
| **Foundations** | the `foundations/` folder and its `manifest.json` | `save_foundation` |
| **Always read · When needed · Hidden** | `read-first` · `on-request` · `not-at-start` | the `atStart` field |
| **Your brain and Team's brain** | the project's list of domains | `knowledgeDomains` |
| **Tasks** | `SPEC.md` | `save_spec` |
| **Domain** | `domains/<domain>/` | the `domain` argument |

#### The tabs, in detail

##### Handoffs — where the work stands

**Latest handoff** is a card: who saved it, on which computer and when, its headline, one line and its counts (*2 next steps · 1 open question*). Press it to read it all. It always shows the newest one, also when that arrives from another computer while you look. Beside it, **Who can continue on this computer** has one line per agent harness in use here.

**Copy "continue" prompt** puts one instruction on your clipboard, filled in for this project:

> *Load the project context for "my-app" in the "work" domain from The Curator
> (get_project_context), read the latest handoff, and continue where the last agent left off.*

Paste it into any connected agent harness. In one that has the project's instruction file, saying `continue` is enough.

**How it travels** draws the three routes between this computer and your others ([explained once](multi-harness-guide.md#what-travels-between-your-computers)).

**Until the first save** the tab shows three steps instead: **Connect an agent harness**, **Tell it about this project**, and *Open your agent harness and say "save where we are"*. The step you are on has the one button: **Fix in Setup**, or at the last step **Copy the first message**.

##### Agent harnesses — who can open this notebook

**Simple** shows a grid: one row per agent harness, this computer first, then each other computer *as of* the last thing that arrived from it. A cell has one mark and one word ([the list](#needs-you--the-one-home-of-needs-you-items)), with **Fix in Setup** where something is missing here. Of another computer The Curator knows only what it saved, never its setup. **Pro** shows a table instead: **Connected**, **Last read or save**, each other computer (what a save there proves, for example *saved 4 days ago*) and **Can continue here**. An agent harness you do not use here reads **Set up later** and never asks for anything.

Under it, **Instructions and skills** (Simple and Pro) lists **this project's instruction files** (`CLAUDE.md`, `AGENTS.md`) and **the skills folders on this computer**, each once: which agent harnesses read it, its one state (**Up to date**, **Update available**, **Instructions old**, **Not checked here**…) and, for a file, the route it travels by. A state Setup can fix is itself the press into Setup. **Check again** reads everything once more. More: [§13e](#13e-connecting-an-agent-harness-in-the-app).

##### What they read — what every agent reads first

Under the picture are three rows, and a fourth, **Plan**, while one agent plans. Each opens its drawer:

| Row | Its button | Its drawer |
|---|---|---|
| **Brief** | **Edit** (**Write** when there is none) | The brief, and the [editor](#editing-the-brief) |
| **Plan** *(only while one agent plans)* | none: only the agent that plans changes it | The whole plan, to read |
| **Foundations** | **Add a document…** | A table, **Document · At start · Words** (Tokens in Pro) **· Updated**, with the picker for **Always read / When needed / Hidden** in each row; then **Fit them to the budget**. Press a row to read the document |
| **Your brain and Team's brain** | **Add a brain…** | The brains this project may search, each with **Remove** |

**The Plan row** says who wrote the plan, when it was saved and how large it is, and every agent reads it at the start. In the picture, **Plan** is that text and who plans. The line under the rows says what comes on top for one agent: an agent that builds also gets its own tasks with their latest handoffs, and the agent that plans gets the list of agents. The app can measure this only for the agents of this computer.

**When another person plans** ([Team project](multi-harness-guide.md#situation-3-several-people-a-team-project)), the row and the text name that person. You see the goal, the decisions and the tasks. Anything else in their plan never left their computer, and the page says so.

| The plan says | What it means |
|---|---|
| *Not written yet* | Tell the agent that plans what you want to reach |
| *The app cannot read this file as a plan* | Its text is still shown. Ask the agent that plans to write it again |
| *A newer version of The Curator wrote this plan* | Update The Curator on this computer |

**Add a document…** offers four ways: **From this computer** (pick a folder, tick the files; **Copy once**, or **Keep in sync with this folder**), **From GitHub** (name a repository, tick the files), **Write one here**, and **Ask your agent to draft them**, which copies a request for your agent. The Curator itself sends nothing to a model.

###### Foundations — what the project tells an agent

**The reference documents this project is built on, kept word for word**: architecture, firm decisions, conventions, a roadmap. An agent gets the document itself, not a summary. The whole chapter is [Foundations](#foundations--the-files-that-travel-with-a-project); in short:

| Kind | Where it comes from | Can you edit it here? |
|---|---|---|
| **Written** | You, or an agent you asked | Yes |
| **Copied once** | A file on this computer | Yes; it no longer follows the file |
| **Mirrored** | A folder you keep in sync, or a GitHub repository | No: edit it where it comes from |

One project can hold documents from up to 8 sources at once. A file over 512 KB cannot be added; a project's documents should stay within 200 KB together, and the app says so when they do not. A file whose name is taken gets a readable one (*"lands as …"*). For GitHub, The Curator uses the token saved for the repository's owner in [Setup › GitHub access](#github-access): there is no token field here.

**"When needed" is not hidden**: the agent sees the document in its list and opens it by name. The mark is kept in The Curator's own list, never in the document. **Which document for which kind of work is a sentence, not a checkbox**, so it belongs in your brief under **"Read before you…"** ([example](#writing-a-standing-brief)).

#### Project context — the brief, Handoffs and Save history

**A project's memory is your standing instructions and the place where the work stopped.** It *supersedes*: every save replaces the one before it, because a problem you solved must be able to stop being true.

| Word | What it is | Where you see it |
|---|---|---|
| **Brief** | Your standing instructions. Agents read it on every start and write it only when you ask | **What they read › Brief** |
| **Handoff** | What one agent leaves for the next | **Handoffs › Latest handoff** and **Earlier work** |
| **Save history** | One line for every save. It only grows, so read an old line as history | **Every save** |

- **Each computer keeps its own handoff.** That is what makes two computers safe: no two of them ever write one file. A handoff written on another computer says so, and its next steps are worth reading against your own
  checkout before you act on them.
- **Two agent harnesses on one computer** are kept apart by name: each saves under its own.
- A line in the Save history holds at most 200 characters. A cut summary is a shorter label, never lost work.

##### How to organise your work-streams (scopes)

**A scope is the name a handoff is saved under. Your agent chooses it, and you can tell it how.** On screen you see it only in Pro, as **Saved under**. Without a rule of yours, each agent harness saves under its own name (`claude-code`, `antigravity`, `opencode`), and that is right for most projects. Read on only if you want more than one handoff per agent.

> **Two agents or two computers for the first time?** Start with [One project, several AI agents](multi-harness-guide.md). If one agent plans and others build, each task has its own handoff and you need no scope rule at all.

###### The five words, side by side

| On screen | On disk | What it is | How many |
|---|---|---|---|
| **Brief** | `state/<project>/project.md` | Your standing instructions | **One per project**, shared by everything below |
| **Saved under** *(Pro)* | the `<scope>/` folder | The name of one thread of work: `claude-code`, `auth-refactor`, `session-2026-09-25-docs` | As many as are used |
| **Computer** | the `<machine>/` folder inside it | The computer that saved, recorded for you | One per computer that saved under that name |
| **Handoff** | `<scope>/<machine>/current.md` | Where that thread stood at its last save there | **One per project × scope × computer** |
| **Save history** | `<scope>/<machine>/journal.jsonl` | One line per save; only grows | One per handoff |

```mermaid
flowchart TD
    P["PROJECT — lumina<br/><i>project.md — the ONE brief every scope reads</i>"]
    P --> S1["SCOPE — main"]
    P --> S2["SCOPE — auth-refactor"]
    S1 --> M1["COMPUTER — laptop"]
    S1 --> M2["COMPUTER — desktop"]
    S2 --> M3["COMPUTER — laptop"]
    M1 --> H1["current.md — the handoff<br/>journal.jsonl — the Save history"]
    M2 --> H2["current.md — the handoff<br/>journal.jsonl — the Save history"]
    M3 --> H3["current.md — the handoff<br/>journal.jsonl — the Save history"]
```

**What a save does:**

| You save… | What happens |
|---|---|
| Under a name that already has a handoff **on this computer** | That handoff is **replaced**, not merged. One line is added to its Save history |
| Under a **new** name | A new handoff is created |
| Under the same name **on another computer** | That computer gets **its own copy** beside the first |
| From **two agent harnesses on one computer**, same name | They write the **same file** and replace each other's handoff ([how to avoid it](#several-agent-tools-on-one-computer)) |

- **`latest` is only for reading.** It opens the newest handoff of the project, by the agent's own recorded save time (the file's time only when none was recorded), and the answer says which one it opened.
- **A scope is created by saving and by nothing else.** There is no rename. To retire one, stop using it; to remove it, [delete its handoff](#deleting-a-handoff).
- A name becomes a safe folder name: lower case, `feature/auth` becomes `feature-auth`, at most 64 characters.

###### Six patterns, and the line for your brief

Pick one per project and write it into the brief, where every agent reads it.

| Pattern | Use it when | Paste into the brief |
|---|---|---|
| **One stream** | One thread of work, and you only want *where things stand now* | Nothing: each agent harness uses its own name. Or, for one fixed name: *"Save working state under scope `main`."* |
| **One scope per session** | Long projects where each session's handoff should stay readable | *"Save working state in ONE scope per session named `session-YYYY-MM-DD-topic` (date and topic); save early and often; always before you stop."* |
| **One scope per work-stream** | Several features in parallel, each resumed on its own | *"Use one scope per work-stream, named after it (e.g. `auth-refactor`); a new stream gets a new scope."* |
| **Several computers** | Laptop and desktop on the same project | Nothing: each computer has its own folder |
| **Several agent harnesses on one computer** | Two agents on the same project | Nothing, or for several threads each: *"Each agent saves under its own scope: `<harness>-<topic>` (e.g. `antigravity-api`, `claude-code-ui`); never save under another agent's scope."* |
| **Handing a session over** | Context full, another agent harness, another computer | Nothing: it is a habit, below |

**What each one costs.** With one stream, the full text of yesterday's handoff is gone when today's lands; only its headline stays. With one scope per session, **Earlier work** gets longer; name the topic, not only the date. With one per work-stream, reuse the name while the work continues: a new name for the same work splits its history.

**Several computers.** Back up before you start and after your last save, or turn on the fast lane. The brief has no computer in its path, so edit it on one computer and back up before you edit it on the other. The whole picture, and what travels by git: [Situation 2](multi-harness-guide.md#situation-2-one-person-two-or-three-computers).

<a id="several-agent-tools-on-one-computer"></a>**Several agent harnesses on one computer.** The instructions your agents get tell each one to save under its own name, and a save that names its agent harness but no scope goes to that name too. Nothing refuses a save under a shared name; the app notices it afterwards, when the two have taken turns, with a red notice: *"Two agents are writing the same handoff."* Measured in September 2026 in Claude Code: Sonnet 5 used its own name in 8 of 8 runs, the small Haiku 4.5 in 3 of its 5 saves. So look once at **Every save** (Pro shows the names) after each agent's first save.

- **An open conversation does not see another agent's saves by itself.** Say `continue`, and it reads the project again; if it does not, start a new conversation.
- **Working in parallel, let each agent open its own handoff by name** (*"resume `claude-code-ui`"*), because `latest` opens whoever saved last. To hand one piece of work over, `latest` is right.
- **Reading another agent's handoff is always safe**; only saving into it is not.
- **Hooks** ([§13c](#hooks-what-they-can-do-on-your-harness-and-what-they-cannot)) hand over the newest handoff at the start and ask for a save under the agent's own name. To pin another name, add `--scope <name>` to their commands.

**If one agent does replace another's handoff**, the replaced text is kept once, as `previous.md` beside the new one in the project's folder on disk. An ordinary save by the same agent keeps no copy, and neither does a save that names no agent. The Save history still has every line.

**Handing a session over.** Ask for a **complete** handoff (*"save a complete handoff now; we are continuing elsewhere"*), wait until the agent confirms the save, back up if you change the computer, then open the new session with:

> *"Resume project `lumina` from The Curator: call `get_project_context` with scope `latest`, tell
> me which scope you opened and the rules you are following, then continue from its next steps."*

###### Three questions people ask

<a id="do-i-keep-one-handoff-or-make-new-ones"></a>**"Do I keep one handoff and let it be overwritten, or make new ones?"**

Both are right, for different work, and the scope line in your brief decides.

| | One handoff (the same name every time) | New ones (a new name) |
|---|---|---|
| **Right when** | You only need *where things stand now* | Each session's handoff should stay, or several threads run side by side |
| **What you keep** | The newest in full, older ones as a headline | Every handoff in full |
| **Resuming** | Always simple | `latest` opens the newest; name a scope for another |
| **The cost** | Yesterday's full text is gone | A longer **Earlier work** list |

Do not start a new name for work that simply continues.

<a id="do-i-need-both-claudemd-and-agentsmd"></a>**"Claude Code reads `CLAUDE.md`, Antigravity reads `AGENTS.md`. Do I need both files?"**

Yes, if you use both. Claude Code reads `CLAUDE.md`; Antigravity reads `GEMINI.md` and `AGENTS.md`, not `CLAUDE.md`; Codex, OpenCode and Cursor read `AGENTS.md`. **Setup for this project** writes the same short section into each file your agents need. **Keep your rules in the brief, in one place**: the files only send each agent there. The section, for a project `lumina` in the domain `acme`:

```markdown
## Working state

This repository's working state lives in The Curator (project `acme/lumina`, see
`.curator-project`). Make your first action of every session, before you read code or run
anything, a call to the my-curator MCP tool `get_project_context` with project "lumina",
and call it again when the user says continue or resume. Follow the agent instructions it
returns: they say how to read the brief and handoff and how to save. If the my-curator
tools are missing, tell the user to open The Curator: Setup › Connect your AI agent.
```

The longer rules (how to save, under which name, how to use the foundations) come with the answer of `get_project_context`, so they are always current and you need not change the files again. One `.curator-project` file, holding `domain/project`, serves every agent harness. For Antigravity's files, skills and hooks, see [Antigravity](working-state.md#antigravity-v3760).

<a id="how-do-i-build-from-two-computers"></a>**"How do I build from two computers?"**

Two things travel by two routes: your **code and instruction files** by the project's own git, the **brief, handoffs and foundations** by Backup. Connections and skills do not travel. The table, a day on two computers and the usual mistakes are in [One project, several AI agents](multi-harness-guide.md#what-travels-between-your-computers).

Start the second computer with scope **`latest`** after **Back up now**: it opens whichever handoff was written last, by the agent's own time, and says that it came from another computer. If several threads arrived at once, name the one you want.

###### Three worked examples

**1. One long project, many sessions, one agent.** Put the *one scope per session* line in the brief. Each session: `continue`; the agent opens `latest`, works, and saves under `session-2026-09-25-billing`. A week later each of them is in **Earlier work**, readable in full.

**2. Claude Code and Antigravity, same project, same computer.** Let Setup write the section into `CLAUDE.md` and `AGENTS.md`. Each agent saves under its own name, so nothing more is needed. If each runs several threads, add the `<harness>-<topic>` line and start each one by name. To let one of them plan for the other, [orchestrate the project](multi-harness-guide.md#let-one-agent-plan-orchestrate).

**3. Laptop by day, desktop in the evening.** Laptop: the agent saves, **Back up now**, `git push`. Desktop: `git pull`, **Back up now**, `continue`. The agent opens the laptop's handoff and says so; its own save lands in the desktop's own folder.

<a id="knowledge--which-domains-a-project-draws-on"></a>

##### Your brain and Team's brain — which brains a project draws on

**What they read › Your brain and Team's brain** lists the brains this project's agents may search. They are searched when a task needs them and never read at the start. With nothing chosen, a project searches its own domain. **Add a brain…** lists all of them in two groups: **Your brain** (your own domains) and **Team's brain** (the read-only copy of each Shared Brain you are in); the ones already chosen say *Added*, and the last one cannot be removed. Adding a Shared Brain is how a team's knowledge reaches every member's agents. It changes only the project's list, never a brain.

Ask does not widen because of this: it still reads **one** domain, the one you picked ([§9](#pin-a-project-and-the-answer-reads-its-context-too)).

<a id="history--every-saved-note-pro"></a><a id="older-handoffs-and-every-save"></a>
#### Earlier work and Every save

**Earlier work (N)** holds every handoff that is still kept in full but is not the newest, grouped by agent harness. Press one to read it.

**Every save** holds every save in the timeline's range (7 days; in Pro also 30 days or all), newest first, under one line that says how many can still be opened in full. Columns: **Saved · Agent harness · Computer · Headline · Kept** (*in full* or *headline only*); Pro adds **Saved under**. A row opens that save; one that was replaced says which later handoff replaced it.

A save is named after the agent harness that wrote it. Different spellings (`claude-code`, `Claude Code (desktop)`) all read **Claude Code**.

#### Deleting a handoff

**Delete this handoff and its Save history…** is at the foot of the **Latest handoff** drawer and of any handoff that is kept in full. It deletes **everything saved under that name**, from every computer that saved it, not only the one you opened. The brief, your other handoffs, the foundations and the wiki stay.

1. A card opens in the drawer: *"Delete the handoffs of “main”?"*, who saved them, and every computer's copy with its headline and age. If a copy came from another computer it says that Backup will remove it there too.
2. Type the name it shows. **Delete these handoffs** works only when it matches exactly; **Keep it** closes the card.

It is moved to The Curator's trash, not erased. **To restore it**, open **Settings › [Trash](#trash)** and press **Restore**. If a handoff of that name was saved since, it comes back as `<name>-restored`. The trash exists only on the computer where you deleted, and nothing empties it by itself. With Backup on, the deletion reaches GitHub and your other computers.

Only you can do this. Agents have no tool to delete a handoff.

#### Reading a handoff

The **Latest handoff** card, a dot on the timeline, a row in **Earlier work** or in **Every save** opens it in the panel on the right: the headline as the title, who saved it, where and when, then the text in its own parts. In **Your brain**, Pro's [Foundations list](#the-pages-tab--wiki--foundations--all) opens handoffs too. The file itself is `state/<project>/<scope>/<machine>/current.md`, plain Markdown that you can also open in Obsidian.

#### Editing the brief

**What they read › Brief**, then **Edit** (or **Write the brief** when there is none). The drawer becomes an editor; a read-only Shared Brain has no **Edit**.

| Part | What it does |
|---|---|
| **Toolbar** | Heading, bold, italic, lists, link, code |
| **Write · Preview · Side by side** | The text, how it will look, or both |
| **Outline** | The brief's headings; press one to jump there |
| **Size** | How long the brief is, against the limit of 32,479 bytes. Over it, the editor says **Too long to save** and by how much |

**⌘S / Ctrl+S** saves. **Esc** closes; if you changed something it asks *"Discard your changes?"* with **Keep editing** and **Discard**.

> **Saving replaces the whole brief.** Keep everything you want in it. Every agent harness reads the new one the next time it starts work here. A brief saved here is marked as written by a person, which tells an agent that its rules are yours. You can also edit `state/<project>/project.md` in any text editor.

#### The freshness dot, one scale everywhere

Where a list shows a small dot beside an age (the documents you can add, the projects you can pin in Ask), it uses one scale. The age in words always stands beside it.

| Dot | Age |
|---|---|
| Teal, with a halo under a minute | under an hour |
| Amber | under 24 hours |
| Grey, filled | under 7 days |
| Grey, hollow | a week or more. Not a fault: finished work looks like this |
| Dashed ring | nothing written, or not known |

#### The notices above the note

Everything that qualifies the last save is a notice at the top of the **Handoffs** tab, never folded. An ordinary save has none.

| Notice | When | What to do |
|---|---|---|
| **Part of the last handoff did not survive the save.** | Content was cut; the notice says what | Ask the agent to save it again |
| **The last handoff was saved in full.** | Only some entries of its list of documents read were not kept | Nothing |
| **The last handoff's summary or a label was shortened.** | Usually a headline over 200 characters | Nothing |
| **The last save replaced a larger handoff.** | The agent chose to replace a much longer one | Nothing it sent was lost; the longer text cannot be recovered |
| **Two agents are writing the same handoff.** | Two agent harnesses save under one name | Give each its own ([how](#several-agent-tools-on-one-computer)) |
| **There is newer state in this project.** | A newer handoff stands under another name | Look in **Earlier work** |
| **‹computer› saved after this computer.** | Another computer saved more recently | **Back up now** before you continue |
| **An agent saved here since you opened this page.** | What you see may not be the latest | **Reload** |
| **Some state here is on disk but is not being read.** | A file could not be read by name | The notice says which |
| **This handoff is longer than the state budget.** | It is over the size a read returns | The end is not shown |
| **Protocol-shaped text in this handoff was neutralised on read.** | Text looked like instructions to an agent | The words are unchanged |
| **This is a read-only copy of a Shared Brain.** | Others of your group may have written what you read | Nothing |

> **There are two clocks behind every age on this page.** The **agent's clock** is the time it recorded when it saved; the **file's clock** is when the file last changed on this disk, which after a backup means when it *arrived*. The file's clock is used only when the agent recorded no time. The page knows when the last save happened, never whether something changed since.

> 💡 **Nothing forces an agent to save.** The instruction file that Setup writes and the [Curator Continuity skill](mcp-user-guide.md#the-curator-continuity-claude-skill--session-handoff-v3170) are what make it happen, and you need both: measured in September 2026, an agent in Claude Code saved in 0 of 4 runs with the skill alone and in 3 of 4 with the instructions as well ([details](#making-sure-your-agent-actually-does-it)). Look at the age of the latest handoff before you close the window.

> 💡 **You can watch this without opening the window**: the optional [menu bar icon](#6b-the-menu-bar-icon-mac-app) shows what needs you and who is working where.

Everything on this page is plain Markdown in your knowledge folder, under `domains/<domain>/state/<project>/`. What belongs in a handoff and what on a wiki page: [working-state.md](working-state.md).

---

## 7b. The three places — ask, knowledge, context

The Curator answers three different questions, and each has one place:

| The question | Where | Chapter |
|---|---|---|
| *What do I know about…?* | **Ask**, the button on Home and on each domain and Shared Brain | [§9](#9-ask-your-brain) |
| *What is in this subject, and is it healthy?* | **Your brain**, one page per domain | [§10](#10-manage-your-domains) |
| *Where does this work stand, and what does an agent read first?* | **Agents' brain**, one page per project | [§7](#project-context--what-the-screen-shows) |

What you share with other people is a fourth: **Team's brain** ([§7d](#7d-home-and-teams-brain)).

<a id="why-three"></a><a id="one-panel-two-hosts"></a><a id="one-vocabulary"></a>
**One way to add a source, in two places.** The **Add** tab of a domain's page and the page behind Home's **Add a source** start the same work. A batch that you start in one is there, live, in the other.

<a id="the-shared-kit-v430"></a>
### Reading the screen

The same few marks are used on every page. None of them speaks by colour alone; a word always stands beside it.

| Mark | What it tells you |
|---|---|
| **◆** amber | This needs you |
| **✓** green | In order |
| **○** grey, hollow | Off, not set up or not checked. Not a fault |
| **●** grey, filled | Something waits, and nothing is wrong |
| **↑** in a ring | An update is available; what you have still works |
| **✕** red | Something failed; the line beside it says why |
| **A turning mark** | It is being checked |
| **The coloured dot before a name** | Which domain it is, the same colour on every screen and in the menu bar |
| **≈** before a figure | An estimate |

**A warning, a cost or an outcome never sits behind a fold.** Explanations may fold; those never do.

**A domain keeps its colour.** It is recorded in the domain's own folder (`.curator-identity.json`), so it survives a rename and is the same on your other computers. There are twelve colours; none of them is the green, amber, red or grey of the marks above.

A figure's size is counted in steps of 1,024 (1 KB = 1,024 bytes).

### The domain page, top to bottom

Open **Your brain** and pick a domain:

```
Your brain / Domains                                   [ Ask Early Computing ] [ ··· ]
● Early Computing ⓘ
312 pages from 53 sources · last added 2 days ago   ◆ 3 choices wait
GOES TO  [ Lab Notes ◆ 23 pages to send › ]  [ 2 projects › ]
 Add    Pages 312    Health ◆3
```

The state line, **Goes to**, the three tabs (**Add · Pages · Health**) and the **···** menu are described in [§10](#what-a-domains-page-shows-you).

### Where first run sends you

To **Home**, with **Setup** open beside it. Setup's section **Get started** asks for an API key, and **Your brain** for a first domain. Your brain is on another computer already? Take one of the [three ways to begin](#your-brain-is-empty-three-ways-to-begin). Press **I only use agents** if you need no key: project context and the connection to your agents work without one. See [§5](#5-first-run--the-setup-panel).

---

## 7d. Home and Team's brain

### Home — what needs me, anywhere?

```
 The Curator / Home                                          [Ask] [Add a source]
 Home ⓘ
 Two agents here, two on your other computer.  ● 2 changes since your last backup … [Back up now]
 This computer: Studio Mac · Rename

 NEEDS YOU ◆1
   23 pages are ready to send to the Shared Brain Lab Notes        [Send 23 · ≈ $0.015–$0.086]

 WHO IS WORKING WHERE ⓘ
 ┌ Studio Mac  this computer      live ┐   ┌ Your backup ───────────┐   ┌ Travel MacBook   as of its backup 30 min ago ┐
 │ Claude Code            ● in use now │ ─ │ GitHub · you/my-brain  │ ─ │ Claude Code    open at that backup           │
 │ Antigravity        used 40 min ago  │   │ [Keep computers in step…]│   │ OpenCode       open at that backup           │
 └─────────────────────────────────────┘   └────────────────────────┘   └──────────────────────────────────────────────┘

 HOW YOUR KNOWLEDGE MOVES
   THIS COMPUTER                                   YOUR GITHUB        ELSEWHERE
   [3 agent harnesses] ─ [My Curator · MCP] ─ [Your brain    ] ─ [Backup      ] ─ [Travel MacBook]
                                               [Agents' brain ]                  ┄ [Claude & ChatGPT · Not set up]
                                                                 ─ [“Lab Notes”] ─ [Your team · 4]

 Your brain · Team's brain · Agents' brain: one card each
 WHEN YOU HAVE TIME
   Project exhibit-site · Update available · agent instructions    [Fix in Setup]
```

Home reads from the top: what needs you, who is working now, how it all connects, what is in each brain, and what can wait.

**Who is working where** shows each agent harness with the project it works on. **This computer** is live. *In use now* means that it asked The Curator in the last 10 minutes, *open now* that it is connected, and *used 3 days ago* when it last asked. The Claude app is one row, with its chat as a quiet line under it. Claude Code in a terminal or an editor is a row of its own.

**Your other computers** are never live: they show what arrived from them, *as of its backup*, or *last change 2 min ago* when they are [kept in step](#the-fast-lane-keep-your-computers-in-step-v4180). What The Curator knows about them is what they saved, never their setup. If you work in a [Team project](multi-harness-guide.md#situation-3-several-people-a-team-project), the other people stand there too, *as of their last update*. While one agent plans a project, each row names its task.

**The backup line** beside the first sentence appears while something here is not on GitHub yet, with **Back up now** and whether automatic backup is on.

Below are up to three lists. Each row has one button:

| List | What is in it |
|---|---|
| **An agent can't work** (red) | Connecting an agent failed |
| **Needs you** (amber) | What only you can do: a step in Setup, a task somebody asks you to accept, your merge, pages to send, a backup that failed or waits for 3 days, a save under another name |
| **When you have time** (grey) | Updates that are available, things to commit, choices in Health |

- The number on **Home** in the rail counts the red and amber rows.
- **Not now · back in 3 days** puts an optional row aside (Health choices, old instructions), on this computer. A backup, a failure, anything that costs money and a save under another name cannot be put aside. It stays visible as *1 snoozed*, with **Show**, and comes back early if it changes.
- **An agent harness counts as in use here** when it is connected now, called The Curator in the last 14 days, or saved the project from here in the last 30. Only those can need you. Others read **Set up later**.
- **Nothing is guessed.** A domain or project never checked on this computer reads *Not checked*, and Home says so instead of *Nothing needs you right now*. The free Health check runs by itself, one domain at a time, while the app is idle.

**How your knowledge moves** is a map of where your knowledge goes, in three places: **this computer** (your agent harnesses reach your brain through **My Curator**, the connection they use, called MCP), **your GitHub** (Backup, and each Shared Brain) and **elsewhere** (your other computers, your team, and Claude and ChatGPT on your phone and the web). A solid line is a way your knowledge travels now; a dashed one is not set up yet. Point at a place to see what travels there; press it to go there: its page, or the right step in Setup when it is not set up yet. The map grows as you set things up, and stays the same size: many computers become one card that lists them, many agent harnesses one card that counts them. Who is on what is in **Who is working where**, never twice. When a backup has just run, its line lights once.

**Who is working where** shows at most four agent harnesses here (the ones in use, open or used today) and names the rest on one line, and at most two of your other computers, then one line with the others' names.

**Pro** adds a strip with the calls of the last 24 hours.

### Your computers — their names

Each computer has a name, such as *Studio Mac*, that you see wherever The Curator speaks of it.

- **The first name** is your computer's own, without the owner's part (*Sam's Mac mini* becomes *Mac mini*). If there is no such part, it is a plain word (*Mac*, *Windows PC*), so your personal name never travels by itself. **Rename** changes it.
- **It travels with Back up now**, in a small file in your knowledge folder (`.curator/computers/`). The file holds the name, Mac, Windows or Linux, which copies of The Curator run here, what was open at that backup and whether automatic backup is on: never a path, a key or your computer's own full name. Without Backup nothing is written there. Your other computers see a new name after this computer's next backup.
- **Two copies of The Curator on one computer count as one.**
- Renaming never moves a handoff. A computer you no longer use stays in the list; it cannot be removed yet.

### Team's brain — the Shared Brains list

A table with one row per Shared Brain: its name and your role (*admin* or *member*), the domain you send from, **You send** (*23 to send*, or everything sent) and **You get** (*Updated 1 day ago*). Each row has at most one button: **Send**, with its price, when pages wait, else **Get updates**. An older copy is a fact, never a warning: The Curator cannot know what the group wrote since without asking GitHub.

**Start or join**, at the top right, has two doors:

| Door | What happens |
|---|---|
| **Join** | Paste the invite code someone sent you. It is read on this computer and says which Shared Brain it is for. Then your GitHub token, what you share, and **Join** |
| **Start a new one** | You become its admin. Make the empty repository on GitHub first |

An invitation to a *project* is something else: that is joined in **Setup › Join a Team project**.

### One Shared Brain's page

Press a Shared Brain's name. Members and admins see the same page; **Shared Brains** at the top goes back.

1. **The picture**: you and the others send pages into the shared wiki; your read-only copy comes from it. Your arrow turns amber when pages wait.
2. **Send your pages**: how many are ready and from which domain, with the price on the button. The group gets an AI summary of each page, never your original files. You confirm before anything is sent.
3. **Get the group's updates** brings the shared wiki into your copy.
4. **Combine what people sent** *(admin only)* puts everybody's pages together. The AI is asked only where two people say different things, so the price is per difference (≈ $0.0005 each) and the outcome says what it cost.
5. **Who wrote it**: everyone who has sent pages, with their share. Pro shows numbers. An admin removes a person in that person's drawer. **That erases everything the person sent** and rebuilds the shared wiki from everyone else; it cannot be undone, and it needs the admin code.
6. **This connection**: whether your GitHub token still works, checked when the page opens. Its **›** opens your GitHub token with **Open GitHub access** ([where you replace it](#github-access)), what is shared, the admin code (**Rotate…**, admin only) and **Leave ‹name›…**. Leaving removes only this connection from this computer: your files and your copy stay, pages you have not sent stay unsent, and you remain a collaborator on GitHub until the admin removes you. **If you are the admin, your admin code goes with it**, and joining again does not bring it back ([what you lose](shared-brain-user-guide.md#leaving-a-shared-brain)).
7. **Projects**: which of your projects use this Shared Brain, and Team projects you can join.

GitHub answers for the repository as a whole: a GitHub token that may only read can still show *GitHub token works*, and then a **Send** is refused with the reason. If GitHub cannot be asked, the row says so; that is not the same as a refused token.

**Invite** *(admin only)*: add the person on GitHub (**Open GitHub**), send them the invite code (**Copy the invite code**), and they join with it. The code is not a password and not your admin code.

## 7c. Simple and Pro

The Curator has **one switch, Pro**. Off, which is the default, every screen gives you **the answer and the next step**. On, it gives you **every detail and control**, mostly in tables.

1. **Nothing you need is ever Pro-only.** A warning, a cost, a refusal, a question and the result of a press are in both.
2. **Every everyday task finishes in Simple.** The few that need Pro are named below.
3. **A button does the same thing in both**, under the same name.
4. **A Pro setting you changed is said in Simple**, so nothing runs on a value you cannot see.

**Where it is.** On the rail, above the sun and moon, on every screen. Press it, or Tab to it and press Space. Home's last line offers it too (*More detail in Pro view (free)*), and most pages have a quiet **Turn on Pro**.

**Everyone starts in Simple. It is free**: nothing is locked behind it. It is saved on this computer and not backed up, so two computers can differ.

| On the project page | Simple | Pro adds |
|---|---|---|
| **Sidebar** | Your projects, each with Setup's word for it | A filter field, how many handoffs |
| **Handoffs** | Needs you, Latest handoff, How it travels, the timeline, Earlier work, Every save | The time range, a lane per agent harness, saves per day, the name each save went under |
| **Agent harnesses** | The grid, and **Instructions and skills** | A table instead of the grid; the same **Instructions and skills** |
| **What they read** | Sizes in words | Sizes in tokens, and buttons for other window sizes |
| **Tasks** *(while one agent plans)* | Who builds what, how far each task is, what needs you | The same picture, with pull request numbers, *after T-004*, each agent's last sentence, and the time range |

| On a domain's page | Simple | Pro adds |
|---|---|---|
| **Sidebar** | Each domain with pages, age and health mark | Its last write |
| **Add** | Each file's price, the total on the button, **Added recently** | Tokens and AI calls per file, **Change** beside the model |
| **Pages** | What it holds, search, one row per page | A table with path, links and size; **Domain files**; the list **Wiki · Foundations · All** |
| **Health** | One list | The same as a table, with the last repair |

| In Ask | Simple | Pro adds |
|---|---|---|
| **List** | Conversations, search, delete | **From**, **Select**, message counts |
| **Answer** | Text, **Cited pages**, its cost, every notice | Model and time; each page's type and links; the model's thinking where it is sent |
| **Question box** | Domain, **Ask** with its price, the quiet line | Project, answer length, model |

| In Settings | Simple | Pro adds |
|---|---|---|
| **General** | Update, appearance, the map, the default domain, the system check | Every check in a table; a line about this install |
| **AI model & keys** | One row per provider, your model with the price of a typical article, Ask, the limits in a sentence | Rates, **Used by**, **All models**, **Test on my knowledge**, the limits' fields |
| **Knowledge folder** | The folder and how many pages | Each domain's pages; the token's last characters |
| **Trash** | Everything | Each item's folder |

In **Backup**, Pro adds the tabs **Changes** and **Connection**. On **Home** it adds the activity of the last 24 hours.

**If a control this guide describes is not on your screen**, check whether Pro is on. What appears only in Pro is marked *(Pro)*.

---

## 8. Add a source

"Adding" means feeding a document to your The Curator. This is how you build up your knowledge.

> **For developers:** [docs/ingestion-pipeline.md](ingestion-pipeline.md) is the technical deep dive — every stage, every safeguard, the full failure-mode catalogue, the quality contract.

### What actually happens to your document

Add is not "upload a file and store it". The document is read once, taken apart into the ideas and things it is *about*, and those become pages that link to each other — and to pages earlier documents already created.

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

**The part that matters most is the merge.** Adding a second document about the same person does not create a second page about them — it adds to the one that exists. That is why the wiki gets *better* the more you feed it, rather than just bigger, and it is the whole difference between this and a folder of files.

**Numbers and technical details are kept.** A price list, a budget, a plan, a contract, a spec or an architecture document is valuable for its specifics, so its summary page also gets a **Key Facts** section with the figures exactly as the source writes them. Ordinary articles are unchanged. See [What add keeps from a document full of numbers or technical detail](#what-add-keeps-from-a-document-full-of-numbers-or-technical-detail) below.

### What add keeps from a document full of numbers or technical detail

*(v3.98.0)* A brain, a team brain or a Shared Brain earns its value over years, and much of what it has to hold is not an idea from an article: what a company charged, what was agreed, how a budget moved from one year to the next, how a product is built. When a source is measurably full of numbers, code names or tables, add keeps them.

**When it switches on.** The Curator counts the figures, code-style names and table rows in the source before it asks the AI for pages. Below the threshold the adding is exactly what it was before v3.98.0, with no Key Facts section.

| Source | Key Facts section? |
|---|---|
| Pricing, budgets, plans, reports, contracts, results | Yes |
| Architecture documents, specs, API references, decision records with code names or tables | Yes |
| Articles, essays, interviews, notes whose numbers are incidental | No: added as before |
| A technical document written as plain prose, with few code names or figures | May not be recognised, and is then added as an ordinary article |
| An essay dense with dates or citations | Can pass the threshold and get a Key Facts section |

**What it keeps.**

| | What you get |
|---|---|
| The summary page | A `## Key Facts` section after Key Takeaways, up to 40 bullets: each figure exactly as written, with its unit, what it is, its condition, and its period, date or version when the source gives one. Never a bare number. |
| Identifiers | Endpoint paths, configuration keys, file names, field names and version strings stay letter for letter, in `code` style. |
| Entity and concept pages | Keep the figures that belong to them (the product page keeps its price, the service page its port), with the same period or version. |
| Tables | A short table (up to 15 rows) is allowed, but models rarely write one: expect bullets. A source with more than 40 table rows says in the adding report that the wiki keeps a selection; the full tables stay in the original file in the domain's `raw/` folder. |
| Ask | Reads a summary's Key Facts when it chooses which pages to load, so it can answer and calculate from them ("what do I earn with 14 participants?"). |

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

**Reading an older source again.** A source with figures, code names or tables that was added before v3.98.0 can be read once more with the same model to add its Key Facts. Drop it in again: the dialog says why and what it will cost before you press, and in a batch the estimate includes it and names the file. It is one reading; after it, reading the file again with that model makes no AI call. Nothing already written changes. See [Re-adding a source](#re-adding-a-source-and-why-its-safe).

**When a later document changes a figure.** A source with figures that updates pages your wiki already has (next year's annual report, a v1.5 changelog for a product you added at v1) is shown what those pages say now, before it writes. Each page whose facts it changes gets the new or changed facts as Key Facts lines with their year or version and the source, and the earlier value, for example:

```markdown
## Key Facts
- `risk-svc` listens on port 7103 (v1.4)
- As of v1.5 (tidewater-ledger-v1.5-changes): `risk-svc` listens on port 7113 (was 7103)
```

Nothing is removed: the old line stays, so the page shows how the value changed and Ask can answer "what is it now, and since when". Measured on a product's architecture changelog, 9 runs per model: the new port reached the product's existing pages in 8 of 9 runs on Claude Haiku 5.5 (before: 0 of 9) and 7 of 9 on solar-pro4 (before: 1 of 9); the changed timeout in 9 of 9 on both. The AI can still put a change only on the new document's summary, or on a new page of its own. It costs a little more: about $0.01 more per follow-up on Haiku 5.5, and the estimate includes it. An ordinary article, and a first document into an empty domain, are read exactly as before.

**Which model to use for data-heavy sources.** Cheaper models keep fewer facts. Measured on one real pricing document with 29 facts, 3 runs per model (v3.98.0):

| Model | Facts kept, of 29 |
|---|---|
| Gemini 3.5 Flash Lite | about 19 |
| Claude Haiku 5.5 | about 26 |

If the figures matter, add that source with the stronger model (see [§16b](#16b-choosing-your-ai-model)).

**Known limits.**

- A technical document written as plain prose may not be recognised (see the table above).
- Large tables are summarised, not copied row by row.
- Ask matches words exactly: ask with the words the document uses.
- Through Shared Brain, facts travel as one-line statements, so a table does not cross as a table.

**A domain or a project's Foundations?** Adding an architecture document or a spec into a domain turns it into wiki pages that compound with every later source: the service page grows as more documents mention it, and Ask can answer across them. A project's [Foundations](#foundations--the-files-that-travel-with-a-project) (foundations) are something else: canonical text kept word for word and handed to an agent at the start of a session, never summarised. Both are valid. Use a domain for knowledge you want to ask and build on; use Foundations for the text an agent must work against exactly.

### Supported file types

| File type | Extension | Example use |
|-----------|-----------|-------------|
| PDF | `.pdf` | Research papers, book chapters, reports |
| Text file | `.txt` | Articles you've copied, lecture notes |
| Markdown | `.md` | Notes from other apps, written summaries |

> **PDF tip:** Only text-based PDFs work. If a PDF is a scanned image (like a photo of a page), the text cannot be extracted. In that case, copy-paste the text into a `.txt` file instead.

> **Text encodings:** save `.txt` and `.md` files as UTF-8. A file saved in another encoding (an older Windows or Mac encoding, for example) is still added, but letters outside plain English, such as č, ž or é, are replaced by a replacement mark (�), and the adding's report says so and names the file. Re-save it as UTF-8 and add it again to keep them. The Curator does not guess the encoding: a wrong guess would put wrong letters into your wiki without warning. UTF-16 with a byte-order mark is read correctly. The copy kept in `raw/` stays exactly as you uploaded it.

### How to add

> **On a domain's Add tab** the steps are shorter: drop or choose the files, read each
> one's price, press **Add N to the wiki** — see [Add](#add). The steps below describe the
> full page that **Add a source** on Home opens.

1. Press **Add a source** on Home
2. Confirm the **destination domain**, in the picker or in the **destination list** beside the rail
3. Drag your file onto the drop zone — *"Drop a source here / or browse your files"*, with *"2 or more files at once starts a batch"* underneath — or click **browse your files** to pick one. Changed your mind? A **×** beside the file name removes it before you add, so you can pick a different one — including the same file again — without reloading the page.
4. Click **Add**
5. Wait. A progress bar names the current step ("AI is analyzing the document…") with a percentage and a running timer beside it. This usually takes **15–60 seconds** depending on the document length. Do not close the browser or refresh the page. See *Understanding the progress bar* below if it looks like it's stuck.
6. When it finishes you get a specific result, not a "Done!" — e.g. *"Wrote 7 new pages · updated 4 existing · +6.1 KB"* — followed by the full list of pages created or updated

> **Where a drop counts.** On a domain's page only a file dropped inside the **Add** tab is taken; elsewhere on the page it is refused, so that the browser does not open it and leave the app.

#### The Add screen has two shapes, and the cause is always on screen

Whether you are adding one file or a batch, the screen lays itself out the same way (*rewritten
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

**The panel beside the rail is a destination list.** Every other view's side panel is a list of the things that view acts on, and Add's is the place your file is about to land: one row per domain, each showing how many pages it holds, how long ago it was last written to, and what that last write was. While something is being written, the rows are **disabled rather than hidden**, so the list doesn't rearrange itself under your cursor mid-run — and a domain being added into somewhere else in the app is marked **Adding** on its own row, whichever row you have selected.

#### Reading a destination row

Each row shows a domain's name, how many pages it holds, a [dot for how recent it is](#the-freshness-dot-one-scale-everywhere) with the age in words, and what the last write was: *Added · ‹title›* or *Saved to wiki · ‹title›*. A domain nothing was ever written to says so. The age counts calendar days of this computer, because the wiki's log has no time of day.

**The drop zone answers two different questions.** Hovering it looks one way — *you could drop here* — and dragging a file over it looks another, louder way — *let go and this happens*. They are deliberately distinct states, not one highlight doing double duty.

**Dragging from Finder works, and you don't have to hit the zone exactly.** Drop a file **anywhere in the full-page Add view** — the drop zone, the destination list beside it, the space around them — and it lands in the same place as if you had aimed at the zone. In the **Add** tab of a domain page the same convenience is scoped to the tab: a drop inside it counts, and a drop elsewhere on the page is refused rather than opened. Dropping **two or more files at once starts a batch**, exactly as picking several from the file browser does; the two routes go through the same code, so anything true of one is true of the other.

**Dropping files onto a batch that is already running does nothing — and says so.** Once a batch has started, files cannot be added to it (see *Batch add* below for why processing is strictly one at a time), so a drop onto the running batch panel is refused with a short note telling you to wait for it to finish, or — if it has already finished — to **Dismiss** it and drop again. It is never silently swallowed.

### Batch add — queue many files at once

If you select **two or more files**, The Curator switches from the single-file flow above into a **batch queue**: one durable, resumable job that adds every file, one at a time, and survives you closing the browser tab or even restarting the app. Selecting a single file still uses the plain flow described above — nothing about it changes.

**You don't have to choose them all at once.** Selections *add up*, so you can build a batch from as many folders and as many drops as you like: pick a few files, then pick a few more from somewhere else, or drop one file and then drop three more — they all join the same queue rather than replacing what you already chose. The confirm screen lists everything currently queued, with an **× on each file** to drop it, **Add more files** to keep going, and **Clear all** to start over. Adding the same file twice does nothing — files are matched on name and size, so re-picking a folder won't queue anything twice. The cost estimate recalculates every time the list changes.

Once you're in batch mode you stay there, even if you remove files until only one is left — a one-file batch is perfectly valid. Only **Clear all** takes you back to the plain single-file flow.

**1. You see a cost estimate first — nothing is spent yet.** As soon as you pick your files, The Curator shows a confirm screen: every file that will be included (largest first — see below), any files it won't accept (wrong file type, over 50MB), and an estimated cost range in dollars and tokens. **No file is uploaded and no AI call is made until you click Start batch.** You're free to cancel at this screen at no cost.

> **The single most counter-intuitive thing about add cost: it depends on how big your wiki *already* is, not just on the files you're adding — and there's no single "roughly twice as much" rule of thumb.** Every add call re-sends the list of your domain's existing pages, so the AI can link to what's already there instead of creating duplicates. That overhead is a near-fixed cost per AI call, so it weighs far more heavily on a short note than on a long document. Measured against a real ~3,300-page wiki versus an empty one, the *same* document costs roughly **39x** more as a 2 KB note, **27x** more as a 5 KB short article, **15x** more as a 13 KB article, **3.3x** more as a 40 KB chapter, and **2.1x** more once a document is long enough to hit the per-ingest size cap. The confirm screen doesn't guess at any of this — it computes the real ratio **for the files in front of you** (against your domain and against an empty one) and shows that number, not a generic multiplier.
>
> **There's also a size where cost jumps, not just tapers.** Around 15,000 characters, a source crosses from being handled in a single AI call to The Curator's multi-phase pipeline (see below). That roughly doubles the input tokens for the same document — so two similar-looking files just either side of that line can show noticeably different estimated costs, and that's expected, not a bug.
>
> **The estimate is a range, not a ceiling.** `usdLow` assumes prompt caching kicks in; `usdHigh` assumes it doesn't. Real spend can land above `usdHigh` — on one real measured batch it came in at just over 103% of the high estimate. Treat the range as your best guide going in, not a guarantee of the final bill.

**2. Files are processed one at a time — always.** Even with a hundred files queued, The Curator adds them strictly one after another, never in parallel — this is enforced as a hard guarantee, not just an ordering convention: even if you double-click Start, open two tabs, or otherwise fire off several requests for the same batch at once, only one file is ever being added at any instant. This isn't a speed limitation, it's a correctness rule: two files adding into the same domain at once would each start out believing the same set of pages already exists, and both could try to create (say) `openai.md` at the same time — producing two competing versions instead of one properly merged page. Processing one at a time is what keeps every page merging correctly. For the same reason, while a batch is actively working on a domain, the single-file **Add** button for that *same* domain is disabled (you can still start a normal single-file add into a *different* domain — a batch on `articles` doesn't stop you from adding into `projects`).

**3. The biggest files go first.** Within a batch, The Curator adds the largest document first and works down to the smallest. Bigger documents build up more of the wiki's vocabulary (entities, concepts) early, so the smaller files later in the batch get to link into an already-richer wiki instead of starting from nothing.

**4. Pause, resume, cancel — you stay in control, and Cancel really does stop.**

- **Pause** finishes the file that's currently adding, then stops. It never interrupts a file partway through — that's what makes it the safe, "nothing is ever left half-done" option. Resume it whenever you like.
- **Cancel** stops the batch **and stops the file that's currently adding, right away** — it interrupts at the next AI call rather than waiting for the file to finish. On a large multi-part document that used to mean watching the batch keep spending for minutes after you clicked Cancel while it finished the file it was on; now it stops within a fraction of a second. Files that hadn't started yet are left as **not started**; anything already fully added before you clicked Cancel stays in your wiki — cancelling never undoes completed work.
- **Resume** continues exactly where the batch left off.

**Pause and Cancel are deliberately NOT the same kind of "stop," and it's worth knowing which one you're clicking.** Pause is lossless by design — it only ever stops between files, so nothing is ever caught mid-write. Cancel means "stop spending, right now," and accepts a small, honestly-labelled cost for that: the file that was interrupted shows as **Stopped**, with a note that says *"Stopped partway through — some pages may already have been written. Re-add this file to complete it."* In practice, an interrupted file usually has written nothing yet — The Curator only writes pages to your wiki after the AI has finished planning and generating content for that file, and Cancel interrupts before that point far more often than after it — but the wording is deliberately cautious rather than promising a guarantee it can't make. Nothing is ever deleted or rolled back by Cancel. To finish a **Stopped** file, re-add it — since it's already recorded in `raw/` as started, you'll need to tick **Overwrite** on the re-add (the same "already added" rule that applies to any file you deliberately re-run).

**Dismissing a finished batch.** Once a batch has finished, been cancelled, or failed, a **Dismiss** button clears the panel and returns the Add view to normal. Dismiss only tidies your screen — it doesn't delete anything or undo any work, and it's deliberately unavailable while a batch is still live so you can't accidentally hide something that's still running.

**5. The batch can pause itself — here's what each reason means and what to do:**

| Paused because... | What happened | What to do |
|---|---|---|
| **The AI provider rate-limited us** | The Curator already retried with backoff and still hit the limit. Nothing was lost. | Wait a few minutes, then click Resume. |
| **The AI provider is temporarily unavailable** | Same idea as rate-limiting, but the provider itself is briefly down rather than throttling you. The Curator already retried with backoff. Nothing was lost — this is on the provider's side, not yours. | Wait a few minutes, then click Resume. |
| **Budget cap reached** | You set an optional dollar cap (see below) and the batch reached it. | Raise the cap, or resume without one, to keep going. |
| **3 files failed in a row** | Three files in a row failed, for any reason — often a sign something systemic is wrong (an unexpected file type, a domain problem), not just one bad document. | Check the error messages on the failed files before resuming. |
| **The app restarted mid-batch** | You (or an app update) restarted The Curator while a file was mid-ingest. | The interrupted file will safely re-run from the start — see below. Just click Resume. |
| **This domain is locked** | Another process (an app update, a backup, or the My Curator MCP) is writing to this domain right now. | Wait for it to finish, then Resume. |
| **Paused** (no other reason shown) | You clicked Pause yourself. | Resume whenever you're ready. |

**6. You can close the tab — or even restart the app.** The batch lives on the server, not in your browser tab, so closing the tab doesn't stop it. Come back later, or just reopen the Add view, and The Curator shows you the batch exactly where it stands, reattaching to the live progress if it's still running.

If the **app itself** restarts mid-batch (a crash, or an update), the batch is deliberately **never resumed automatically** — spending money while you're not there to see it is not a decision The Curator makes for you. Instead, whichever file was mid-ingest when it stopped is safely reset to "waiting," and the batch pauses with an "app restarted" message. **Re-running that file is completely safe.** Adding the same source twice never creates duplicate pages — the same file always lands on the same summary page, and every entity or concept page it touches merges instead of duplicating. Just click Resume when you're ready to continue.

**7. Files you've already added are skipped — and you're told before anything is spent.** If a file in your selection was already added into this domain, The Curator marks it **Skipped** the moment you create the batch, before a single file is uploaded or a single AI call made. You'll see it called out on the confirm screen and in the panel, so you know up front rather than discovering it partway through a batch you've already paid for. Tick **Overwrite existing pages for files already added** on the confirm screen if you actually want to re-add a file that was skipped for this reason.

**A file that needs no AI call costs $0, and says so.** A file that will be skipped, or whose exact content the current model has already read (even under another name), is marked **no AI call · $0** on the confirm screen and left out of the estimate; when such a file runs, its row reads **No AI call was needed, so nothing was spent**, judged from the calls actually made, and the summary counts how many **needed no AI call**.

**8. When the batch finishes: an aggregate report, plus a free Health check.** Once every file has been processed (or skipped, or failed), the panel shows a summary — how many completed, how many failed, how many were skipped, total pages written, total warnings, and total spent. The Curator then automatically runs a **free, local Health scan** (no AI cost) across the whole domain and shows the results — broken links, pages nothing links to, and so on — so you can see the batch's overall effect on your wiki in one place. To act on anything it found, open **Your brain**, pick that domain, and use its **Health** panel ([§17](#17-wiki-health)).

**About the spend figure on a cancelled batch.** If you cancelled the batch, the total is shown as **"at least $X"** rather than a flat number. That's honest, not vague: the AI call that was in flight when you clicked Cancel is never billed back to us in a way we can measure, so every dollar counted was really spent but the last fraction of one is missing.

**When a billed file ran on a model with no published price** — a custom or override model The Curator can't price — the spend line reads **"price not published"** instead of a dollar figure (never **$0.00**, which would read as "this cost nothing"). If some files in the batch ran on a priced model and others didn't, it reads **"at least $X (some files ran on a model with no published price)"** — $X being the true total of only the part it could actually price. The token and AI-call counts are still shown either way, even with no dollar figure to go with them.

**9. Optional: set a budget cap.** On the confirm screen you can set a dollar amount as a spending cap for the batch. Once the running total reaches that cap, the batch pauses (see the table above) rather than continuing to spend. Leave it blank for no cap. If the AI model currently in use has no published price on file (this can happen with a custom/override model), The Curator refuses to accept a cap at all rather than accept one it can't actually enforce — you'll see a clear message explaining why. The batch itself still works fine without a cap; only the cap is refused.

### Understanding the progress bar (v3.0.17)

While adding a source runs, the progress bar shows the current step (e.g. *"Phase 1: planning wiki structure…"*) with a percentage next to it. On a large document, that percentage can sit at the same number for a minute or more. **This is normal — it does not mean the adding is stuck.**

Here's why: several steps are a single request to the AI, and there's no way to show "70% done" partway through one AI response — it's either still working or it's finished. Planning the structure for a long document (Phase 1) is exactly this kind of step, and it's the one most likely to look frozen even though nothing is wrong.

Two things make this clearer:

- **A running timer** next to the percentage (e.g. `42s`, then `1m 15s`) counts up every second for as long as the current step is working. If the timer is moving, the AI is working. If you ever see the timer stop moving *and* nothing changes for several minutes, something has genuinely gone wrong — refresh the page and try again.
- **A short note under the progress bar** says: *"Large documents can take a minute or more per phase — especially planning. The timer above keeps ticking while the AI works; it isn't stuck."*

**If the AI provider is briefly overloaded**, The Curator automatically waits and retries (see [§19](#19-api-keys-cost--free-tier)). During that wait, the progress label turns **amber** and the bar pulses gently, e.g. *"Service busy — retrying in 9s… (attempt 2/3)"*. The timer keeps counting through these retries instead of resetting — so if a step needed two retries before succeeding, the timer shows the whole time it actually took, not just the final attempt.

**In short:** a still percentage with a moving timer = working normally. A frozen timer with no error message = worth refreshing and trying again.

### What happens automatically

The AI reads your document and creates:

- **1 summary page** — the key takeaways in bullet points, plus a **Key Facts** section when the source is full of figures, code names or tables ([what it keeps](#what-add-keeps-from-a-document-full-of-numbers-or-technical-detail))
- **Entity pages** — one page for each person, tool, company, or framework mentioned
- **Concept pages** — one page for each key idea or technique
- **Cross-references** — every page links to related pages
- An updated **index** — a master catalog of everything in this domain
- A **log entry** — a record of this add with today's date

On the second, third, and subsequent adds, the AI reads what's already in the wiki and *updates* existing pages rather than duplicating them. The more you add, the smarter it gets.

### How big a document can The Curator handle?

The models could read a whole book at once.

In practice, The Curator's add-a-source pipeline currently caps the **input** at 80,000 characters (~20,000 tokens) per add to keep latency and cost predictable. **If your source is longer than that, you'll see a red ⚠ Attention entry on the result panel telling you exactly how much was processed and how much was dropped** — content past the cap is not seen by the AI. For long sources, split by chapter or use the multi-phase pipeline (kicks in automatically for inputs > 15k chars):

1. **Phase 1** — outline pass: the AI reads the whole document and produces a list of pages to write (with a required-coverage checklist: one summary, originator entity, every named person/tool/company, every key concept, consolidation rule for closely related sub-ideas)
2. **Phase 2** — batched content: pages are written in batches of 4 per LLM call
3. **Index merge** — the app adds a row to `index.md` for every page the adding touched that the index does not list yet — newly created or merely updated — programmatically (no LLM call), re-reading `index.md` at that moment so a change made while the adding ran is kept. The index stays consistent even on large domains

**Practical guidance:**

| Document size | Behaviour |
|---|---|
| **≤ 25 pages / ~10–15 k words** | Single-pass add (15–60 seconds) — the most common case |
| **25–100 pages / book chapters / long research papers** | Multi-phase pipeline kicks in automatically (~1–5 minutes) — works reliably |
| **200–300 pages / full books** | Multi-phase pipeline still works — possible but **not yet stress-tested at scale**. The 1M-token context is large enough; expect add to take 10–20 minutes. If a very long PDF stalls or runs out of token budget, split it into chapters. |
| **Scanned PDFs (image-only)** | Won't work — there's no OCR step. Convert to text first. |

> The 80k-char-per-call cap is conservative. For now, splitting very long sources by chapter is the safe bet.

### Tips for better results

- **Use descriptive filenames.** `atomic-habits-summary.txt` is better than `notes.txt` — the filename becomes the summary page's slug (v3.0.1-beta.1+), so the file `report-2024.pdf` always lands on `summaries/report-2024.md`.
- **One document per file.** Don't combine ten articles into one file — each document should get its own file so it gets its own summary page. To add many documents at once, select them all and use **batch add** (see above) rather than manually combining them or running the single-file flow over and over.
- **Clean up copy-pasted text.** If you paste an article from a website, remove the navigation menus, cookie banners, and footer text first. Cleaner input = better wiki pages.
- **Mind the rate limits on the free tier.** If you're adding a batch of 5+ documents and you're on Gemini's free tier, expect to hit `429 RESOURCE_EXHAUSTED` partway through — see [§19](#19-api-keys-cost--free-tier).
- **Watch the warnings panel after each add.** If you see "⚠ Source truncated to 80,000 chars" or "⚠ Stub page created", the adding finished but with reduced quality — the warning tells you exactly what to do. Re-adding the same source is safe (see below).
- **A second source on a topic you already have can cost one or two extra calls.** If the AI's reply adds no entity or concept page although the source clearly covers pages you already have, The Curator asks the same model once more, and on Gemini then asks Flash Lite 3.1 once. One line in the result names the models and the extra cost, which is included in what the adding says it cost. It never asks more than twice, and an unrelated, short or first source never triggers it.

### Understanding the adding report (what those "warnings" really mean)

When adding a source finishes, you may see a coloured banner at the top of the result panel that says something like *"Add finished — 12 notes"*. Despite the older "warning" label, **most of these entries are SUCCESSES, not problems** — they're the Curator's safeguards reporting what they caught and fixed for you. As of v3.0.1-beta.12, each entry is now categorised so you can tell at a glance what needs your attention.

There are four categories:

| Category | Icon | Colour | What it means |
|---|---|---|---|
| **Auto-fixed** | ✓ | green | The Curator detected something the LLM did wrong and **already fixed it**. Nothing for you to do — your wiki is cleaner than it would have been. |
| **For review** | ⚠ | amber | The Curator detected something it **can't auto-resolve**. Read the entry; you may want to act via Health or by re-adding. |
| **Attention** | ⚠ | red | Something material happened — usually source truncation. Read the entry; you may need to split the source or take other action. |
| **Info** | ℹ | blue | Contextual note. Usually safe to ignore. |

The banner's outer border colour matches the most-severe entry, so at a glance:

- **Green border** → everything's fine, the safeguards just did some work
- **Amber border** → one or more items need your review
- **Red border** → source truncation or similar — read the report

#### When one line represents many pages (v3.0.17)

Some issues can happen many times in a single add — for example, a dozen pages missing their `.md` extension, or several content batches that each had to be retried. Showing every occurrence as its own line would bury the few entries that actually need your attention under a wall of repeats. A real add that used to show 75 separate warning lines now shows 11.

So, any issue that happens **3 or more times** in one add is collapsed into a single summary line — e.g. *"12 page paths came back from the AI without the '.md' extension and were written correctly (a, b, c, …and 9 more)"* — instead of 12 near-identical lines. Below that (1 or 2 occurrences), you'll still see the individual entry, because at that count the specific page name is more useful to you than a summary.

**No detail is lost by grouping** — it only affects the warnings banner. Every page written during the adding, including every one folded into a grouped line, is still listed individually — with its full path and whether it was created or updated — in the change list shown above the warnings.

Two kinds of entries are deliberately **never** grouped, even when they happen many times: "Keeping both" near-duplicate notices, and a newly-injected "trunk" parent page. Both name a specific pair or page you may want to look at individually — folding them into one line would hide exactly the thing worth double-checking.

#### Full reference of ingest-report entries

| Entry text | Category | What it means | What the Curator did | What you should do |
|---|---|---|---|---|
| *"Outline had N `prefix-*` pages without a parent `concepts/<prefix>.md` — injected the trunk page (granularity-inversion fix)"* | ✓ Auto-fixed | The LLM created several specific sub-concept pages (e.g. `taste-as-moat`, `taste-as-judgment`) but skipped the obvious parent `taste`. | Auto-injected the parent concept page with a clean umbrella summary. | Nothing. You can edit the parent page later in Obsidian if you want richer content. |
| *"Outline omitted originator '<author>' — injected `entities/<slug>.md`"* | ✓ Auto-fixed | The source had a clear byline ("By Dr. X") but the LLM didn't create an entity page for the author. | Detected the byline + injected the missing author entity. | Nothing. |
| *"Outline used originator slug `entities/dr-tali-rezun.md` — redirected to canonical `entities/tali-rezun.md`"* | ✓ Auto-fixed | The LLM used a honorific-prefixed slug. | Redirected to the canonical slug so honorific variants don't pile up. | Nothing. |
| *"Page 'concepts/neural-networks.md' is a spelling variant of the existing 'concepts/neural-network.md' — redirected to canonical …; its content was merged into that page."* (also *"… of 'concepts/x.md', in the same AI reply …"* and *"… planned in the same add … so it is written once."*; grouped form at 3 or more) | ✓ Auto-fixed | The AI proposed a concept whose name differs from an existing page only by hyphens, capitals or a final plural. | Wrote it into the existing page. Everything that page held stays, and the new text it did not already hold goes into matching bullet sections or under *Merged from …*. | Nothing. If the two were really different ideas (`window` and `windows`), split the page by hand. |
| *"Hub linkification: added N wikilinks across M hub-shaped concept page(s)"* | ✓ Auto-fixed | The LLM wrote a "hub" concept page (one that enumerates many sibling concepts) using plain-text item names instead of `[[wikilinks]]`. | Detected hub-shape pages, found plain-text mentions of siblings, wrapped them in `[[brackets]]`. | Nothing — your hub now connects to all its items in Obsidian's graph. |
| *"The AI invented N extra summary page(s) (...) — merged into the canonical summary '...' instead of creating duplicates"* | ℹ Info | The AI wrote its content for a second, differently-named summary page instead of the one the file name always produces for this source. | Merged the extra summary's content into the canonical one and never wrote the duplicate to disk. | Nothing. Re-adding this same source will keep updating the one canonical summary, as intended. |
| *"Page path '...' was missing the .md extension — wrote it as '...'"* | ℹ Info | The AI returned a page path with no file extension (e.g. `concepts/some-idea` instead of `concepts/some-idea.md`). | Added the extension and wrote the page normally — previously this page would have been silently dropped. | Nothing. |
| *"N page paths came back from the AI without the '.md' extension and were written correctly (a, b, c, …and N more)"* (v3.0.17, the grouped form — appears once 3 or more pages hit this in one add, see "When one line represents many pages" above) | ℹ Info | Same issue as the row above, happening on 3 or more pages in this add. | Same fix, applied to every affected page — grouped into one line instead of listing it N times. | Nothing. Every affected page is still listed individually, with its full path, in the change list above the warnings. |
| *"The AI's first attempt at '...' came back unusable, so The Curator asked for a shorter version and saved that instead. This is real content, but it is briefer than the rest — open it and re-add if it reads too thin."* (v3.0.17) | ⚠ For review | The AI's first attempt at writing this one page ran past the response length limit, or came back unparseable. | Automatically retried with a strict "be brief" instruction, and that attempt succeeded. | Open the page from the domain's **Pages** tab. It's genuine content, just shorter than the rest of the wiki — re-add the source later if it reads too thin. |
| *"N pages had to be rewritten more briefly: the AI's first attempt at each came back unusable... (examples). These are real content, but they are briefer than the rest..."* (v3.0.17, grouped form) | ⚠ For review | Same as the row above, happening on 3 or more pages in this add. | Same brevity retry, applied to each page, grouped into one line. | Same as above — check the pages named as examples, or anything in the change list that reads unusually thin. |
| *"Outline proposed `concepts/X.md` — possible semantic near-duplicate (Jaccard 0.XX) of existing `concepts/Y.md`. Keeping both."* (also *"Outline planned two near-duplicate concept slugs …"*) | ⚠ For review | A new concept's name shares at least half its words with an existing one, and is not just a different spelling of it. Same words in a different order count here (`domain-knowledge`, `knowledge-domains`), even at Jaccard 1.00. | Kept BOTH pages. The Curator never merges these on its own: the names look alike, but the ideas are often different. | Open the domain's **Health** tab and press **Compare N pairs** beside *Possible duplicates*. The AI says whether they are the same idea; if yes, merge them at the review desk. |
| *"N of M wikilinks (X%) don't resolve to an existing page. Examples: ..."* | ⚠ For review | The LLM mentioned something that has no page, and no name close enough to mean one. `[[AgentLink]]` or `[[Model Context Protocol]]` for a page that exists are not in this count: The Curator points them at the page, whatever order the pages were written in. | Wrote the pages as-is with the broken links visible. | Open the domain's **Health** tab: **Find targets** beside *links point to pages that don't exist* finds the right page or turns them into plain text. |
| *"The summary `summaries/x.md` is missing a Key Takeaways section — the AI did not follow the summary layout."* | ⚠ For review | The model wrote no `## Key Takeaways` bullets; some write labels such as "Key Takeaways:" instead of headings. A missing `# Title` or source no longer reaches you: The Curator adds both itself, at no cost. | Left the page as written. | Open it from the domain's **Pages** tab, or re-add: if the model writes the section this time it is added, and nothing already on the page changes. The same model gets one more reading for this; after that the press is free and does nothing. |
| *"Two different sources map to the same summary name … — keeping both: this source's summary was written to `summaries/<name>-<6 hex>.md`"* (v3.84.0) | ⚠ For review | Two different files produce the same short summary name (long names that differ late, or names with no Latin letters). | Gave the second one its own summary instead of merging the two. | Nothing required; rename the source if you want a cleaner name. |
| *"Stub page created: `<path>` — AI failed to write content for this page"* | ⚠ For review | The LLM failed to generate content for a planned page even after the page-by-page fallback and the v3.0.17 brevity retry above. | Wrote a clearly-marked stub with the LLM's planned summary preserved. | Re-add the source. The stub page has a `stub` tag so you can find it. |
| *"Page 'entities/talirezun.md' is a spelling variant of the existing 'entities/tali-rezun.md' — redirected to canonical …; its content was merged into that page."* (v3.81.0; grouped form at 3 or more: *"N pages came back under a spelling variant of a page you already have …"*) | ✓ Auto-fixed | The AI named a page slightly differently from one you already have — a missing hyphen, different capitals, or a title such as `dr-`. | Wrote the content into the existing page instead of creating a near-copy, and everything that page held stays: new text goes into matching bullet sections or under *Merged from …*. Before v3.81.0 this happened silently. | Nothing. |
| *"Page 'entities/trust-grader.md' already exists in the other folder as 'concepts/trust-grader.md' — redirected to canonical … (the page that existed first keeps its folder); its content was merged into that page."* (v3.81.0; grouped form at 3 or more) | ✓ Auto-fixed | The AI filed a page under `entities/` while a page of the same name already sat in `concepts/` (or the other way round). | Merged it into the page that was there first, so the wiki never holds two pages with one name; everything that page held stays. Before v3.81.0 this happened silently. | Usually nothing. If the existing page is in the wrong folder — a product filed as a concept, say — move the file into the other folder by hand (in Finder or Obsidian); the next add will then merge into it there. |
| *"The AI wrote N page(s) that were not in its own plan (...). They were kept — check them"* | ℹ Info | The LLM wrote a page it never listed in its own outline — sometimes a legitimate addition, sometimes a near-duplicate under a slightly different name. | Kept the page rather than silently discarding content you paid for. | Open it from the domain's **Pages** tab. If it duplicates an existing page, delete it (or merge it manually); otherwise, nothing to do. |
| *"Page 'X' could not be merged into 'Y' without losing text, so it was not written: 'Y' is unchanged and this page's content did not reach the wiki."* | ℹ Info | A last safety check found that combining the two pages would have dropped a line. This should be very rare. | Left the existing page byte-for-byte as it was and did not write the new page. | Re-add the source to try again. |
| *"The AI returned 'X' more than once with different text. Both are kept on that page: the earlier copy is under 'Merged from X'."* | ℹ Info | A short source's reply held the same page twice, with different words. | Kept both versions on one page instead of throwing one away. | Tidy the page if you want to. |
| *"Page 'X': N passages not added, because they looked mostly like what the page already says (for example '…'). A real new point can be among them: compare the source with the page."* (grouped form at 3 or more: *"On N pages (...), some new wording was not added …"*) | ℹ Info | The AI reused a page you already have and reworded what it says. | Kept what the page held and left out wording that looked like a repeat, so adds don't pile up near-identical text. This is a word count and it can be wrong: in one live check 17 of 19 new facts survived. | Compare the source with the page if the point matters, and add anything missing by hand. |
| *"This source was already added into this domain (same content), so existing pages kept their text and took no new wording (N passages left out) …"* | ℹ Info | A reading of an unchanged file ran only to fill a gap (a stub page, a missing Key Takeaways section). | Filled the gap, left every other page exactly as it was. | Nothing. |
| *"This source's content has not changed and this model has already read it, so no AI call was made and nothing was charged."* | ℹ Info | The same file, the same model, and no gap. | Nothing, at no cost. | Pick another model if you want a second reading. |
| *"This source's content has not changed, and <model> read it before. This reading added new pages and what was mostly new to a page; no existing text changed."* | ℹ Info | You read an unchanged file with a different model. | Added what that model found. | Nothing. |
| *"Source truncated to 80,000 chars (was X chars). Content past the cap not seen by the AI."* | ⚠ Attention | The source was longer than the 80k character cap. | Truncated the input and warned you. The pages it DID write are still good. | Split the source by chapter/section and re-add each part. Or wait for a future release with chunk-and-recombine support. |
| *"Could not extract text from `<file>`"* | ⚠ Attention | The PDF is encrypted, scanned (image-only), or malformed. | Refused the adding and rolled back the raw file so retry isn't blocked. | Run OCR on the PDF (macOS Preview → Tools → Adjust Text → OCR, or `ocrmypdf` on the command line). Or copy the article text into a `.md` file. |
| *"Refused an unsafe/malformed page path '...' — nothing was written"* | ⚠ Attention | The AI returned a page path that can never be a valid wiki page (e.g. empty, a folder with no filename, or containing characters that aren't allowed). This is rare and is a hard safety refusal, not an auto-correction. | Refused to write that one page — every other page from the same add still wrote normally. | That one page's content was lost. Re-add the source; if it recurs on the same source, open an issue — this shouldn't normally happen. |
| *"Claude / Gemini hit the output token limit (N tokens)"* | ⚠ Attention | The LLM's response was cut off mid-write and every automatic recovery attempt for that call was exhausted. Rare — most token-limit hits now recover automatically (see the batch and page entries below, and the planning-recovery entry further down). | Reported the failure honestly — this specific case is NOT transient, retrying the exact same call hits the same wall. | Split the source into smaller parts and add each separately. You can also **pick a model with a bigger output ceiling** in **Settings › AI model & keys** (Pro) — every model row shows its ceiling. On Anthropic, `claude-sonnet-4-6`, `claude-sonnet-5`, `claude-opus-5` and `claude-opus-4-8` allow 128,000 output tokens where the default `claude-haiku-4-5` allows 64,000; every Gemini model on offer allows 65,536. Switching *provider* is also worth trying for the same reason. See [§16b](#16b-choosing-your-ai-model). |
| *"Batch N of M was too large for the AI's output limit — wrote those pages individually instead."* (v3.0.17) | ℹ Info | A group of up to 4 pages the AI was writing together didn't fit in one response. | Automatically retried the same pages one at a time instead of as a group. Nothing was lost. Different from the "hit the output token limit" entry above — that one is an unrecoverable failure; this one is a normal, successful recovery. | Nothing. This just means the adding took a little longer than usual. |
| *"N content batches were too large for the AI's output limit — those pages were written one at a time instead. Nothing was lost; the adding just took longer than usual."* (v3.0.17, grouped form) | ℹ Info | Same as the row above, happening on 3 or more batches in this add. | Same per-batch recovery, grouped into one line. | Nothing. |
| *"The AI returned a page with no path — it could not be written."* (v3.0.17) | ℹ Info | The AI's response for one planned page arrived with no file path attached, so there was nothing to write it to. | Skipped that one page. Nothing else in the adding was affected. | That page's content did not make it into the wiki. Re-add the source, and check the result for anything that seems to be missing. |
| *"N pages came back from the AI with no file path, so they could not be written. That content did not make it into the wiki..."* (v3.0.17, grouped form) | ℹ Info | Same as the row above, happening on 3 or more pages. | Same skip-and-report handling, grouped into one line. | Same as above — re-add the source and check the change list for anything missing. |
| *"While planning the page list, the AI ran past its response length limit… The Curator asked again for a shorter plan and that succeeded, so the adding completed. Note that the retry explicitly asks for FEWER, broader pages, so the page list below is coarser than a first-attempt plan would have been… Planning took N AI calls instead of 1, and your source document was sent to the AI twice."* (or the same message opening with *"The AI's first page plan came back as malformed JSON"*) (v3.0.17) | ℹ Info | On a large or unusual document, the AI's first attempt at planning which pages to write either ran past its own response limit or came back malformed. | Automatically asked again with a stricter, more concise prompt, and that succeeded — the adding completed normally. | Nothing required. But be aware: because the recovery prompt explicitly asks for fewer, broader pages, the resulting wiki is genuinely **coarser** than a first-attempt plan would have been — some detail may be grouped under one parent page instead of getting a page of its own. If a topic feels under-covered, re-add to try again (the AI's output varies from run to run), or split the source and add the parts separately. |
| *"Adding a source is in progress for `<domain>` — please wait"* | ℹ Info | You clicked Backup, Update, or Delete-domain while adding a source was running. | Refused the conflicting operation with a 409. The Update / Backup / Delete buttons auto-grey while adding a source runs, so you usually won't see this. | Wait for the progress bar to finish, then retry. |
| *"Another process is already writing to `<domain>` (file lock held)"* | ℹ Info | The MCP via Claude Desktop tried to write while an in-app add is running. | Refused the MCP write — the in-app add takes priority. | Wait for the in-app add to finish. The lock auto-clears after 30 minutes if a process crashed; you can manually delete `<domain>/.write-lock` if needed. |
| *"This domain has grown large enough that the AI request had to be trimmed: N of M entity/concept pages were left out..."* | ℹ Info | **Very rare** — only appears on an extremely large domain (thousands of pages in a single folder), where the full list of existing page names would be too big for the AI to read in one request. | Kept only the most relevant existing pages in the AI's request instead of failing the adding outright. The full, untrimmed page list is still checked separately for near-duplicates after the AI responds, so this doesn't weaken duplicate protection. | Nothing, usually. If a near-duplicate page appears anyway, let the AI compare them: *Possible duplicates* in the domain's **Health** tab. |

Below the change list and warnings, you'll also see a compact **token & cost footer** — see the next section.

#### Understanding the token & cost footer (v3.0.17)

Below the change list and any warnings, a small line reports the real API usage for this specific add — not an estimate. It looks something like:

> `gemini · gemini-3.5-flash-lite   4 calls   38,204 in / 6,112 out   24,900 cached read`

Reading it left to right:

- **Provider · model** — which AI service and model handled this add.
- **N calls** — how many separate requests were made to the AI. A short document is usually 1 call; a longer one that needs the multi-phase pipeline (see above) makes several — one for planning, plus one per batch of pages.
- **X in / Y out** — input and output tokens. Input is roughly your source document plus the AI's instructions; output is the wiki pages it wrote back.
- **cached read / cache write** (shown only when non-zero) — on longer, multi-batch adds, The Curator reuses parts of the prompt across batches instead of re-sending them every time. "Cached read" tokens are the ones it reused — reading from cache costs a small fraction of a normal input token, so a large cached-read number is where the caching saving (see [docs/ingestion-pipeline.md](ingestion-pipeline.md) §8.1 for developers) actually shows up. "Cache write" is the one-time, slightly-more-expensive cost of setting that cache up on the first batch.

You don't need to act on anything here — it's informational, useful if you're curious what adding a source actually cost, or comparing providers.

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

The plural rule covers **concept** pages only. Entities are usually proper names, where a final `s` can be a different thing (`jones`). For entities, The Curator matches a missing hyphen, different capitals, a title such as `dr-`, and a page of the same name in the other folder, then writes into that page with the same no-loss rule. The **Compare pages for duplicates** scan in Health is the AI-judged tool for anything else.

#### When the AI reuses a page by its exact name

Nothing already on the page is lost, and new wording is added only when it says something new:

| Part of the page | What a later add does |
|---|---|
| Title | Stays. |
| Opening, `## Definition` and any other section | The text there stays first. A new sentence goes directly below it only if it is **mostly new**. |
| Bullets | A bullet that is mostly new is added. One that rewords the page is not. |
| `## Related` and the summary's link lists | A link to a new page is added. A link already listed is not added again, whatever its description says. |
| A section the page does not have | Added at the end of the page, if anything in it is mostly new. |
| A stub page ("Re-add to fix") | Replaced by the real page. |

**"Mostly new" is a word count, with no AI involved:** at least half of a sentence's meaningful words appear nowhere on the page, or it holds a number the page does not have. Measured on three real re-add rounds, about 86% of what it left out really was a rewording and about 92% of new points were kept, so **it does leave out some real new points**, more often on a long page: in one live re-add check, 17 of 19 new facts survived and two were left out. The report says so each time (*"N passages not added"*). To see what went, compare the source with the page, and add anything missing by hand.

**What an AI agent saves for you (`compile_to_wiki`) is treated differently:** you asked for that text to be kept, so every list item, and everything in a section the page does not have, is added unless the page already has it word for word. Only new sentences in a section the page already has go through the "mostly new" test. The agent's reply names what was left out.

This rule covers a different source, or a changed version of one. An unchanged file adds nothing at all (see [Re-adding a source](#re-adding-a-source-and-why-its-safe)). To correct a section, edit the file: adding a source will not replace it.

### Related: things you might also see during add

These are status messages during the adding itself (not part of the report banner):

- **"Service busy — retrying in 9s… (attempt 2/3)"** — Gemini API returned HTTP 503 (overloaded). The Curator retries automatically with exponential backoff (3s → 9s → 27s), shown in amber on the progress bar while it waits (v3.0.17 — see *Understanding the progress bar* above). Add almost always succeeds after the wait. See [§19](#19-api-keys-cost--free-tier).
- **"AI is analyzing the document…"** — The LLM call is in flight. This can take 10–60 seconds depending on document size — watch the timer next to the progress bar rather than the percentage (see *Understanding the progress bar* above). Don't refresh.
- **"Phase 2: writing content, batch N of M…"** — Multi-phase add is processing a batch. Wait for it to finish.
- **"Could not extract text from PDF"** — See the table above.

### Who tells the AI what to do during an add

Two sets of instructions go to the AI on every add, and only one of them is yours:

| | What it is | Who writes it | Can you change it? |
|---|---|---|---|
| **The domain's schema** | The domain's `CLAUDE.md` — its scope, what counts as an entity or a concept, the page formats | Written from the template when you create the domain; after that, **yours** | Yes — edit it any time ([docs/domains.md](domains.md)). The Curator never rewrites it |
| **The app's own add instructions** | The rules every add follows in every domain — one summary per source, always a page for the author and for any product the source announces, reuse existing page names, keep to the three folders, plan 5–30 pages | Built into The Curator; they change only with a release | No |

Since v3.81.0 the app's instructions also say that a source which **introduces, announces, launches or reviews a named product, tool, app, service or project** must give that product its own `entities/` page, even when concept pages already cover its features. New domains' templates name tools and products as entities too. An existing domain's `CLAUDE.md` is left exactly as you have it.

<a id="why-didnt-the-ingest-create-a-page-for-x"></a>**"Why didn't the adding create a page for X?"**

The AI decides the page list for each source, and it can still leave something out or file it in the other folder. Check, in this order:

1. **Adding's report** — the result panel, and the same text in the domain's `wiki/log.md` under that add's heading. A *"redirected to canonical"* line means X's content went into a page that already existed, possibly in the other folder (see the table above).
2. **Search for it** — X may exist under a slightly different name, or in `concepts/` instead of `entities/`.
3. **Health** on the domain's page ([§17](#17-wiki-health)) — broken links to X show that pages mention it and nothing was written for it.
4. **Fix it** — re-add the source (safe, see below), or ask your agent through the MCP to create the page.

Asking **Ask** why is not useful: Ask reads your wiki's pages and the domain's schema, but it cannot see how adding a source ran or the app's own instructions. Since v3.81.0 it is told to say so and point you to the report and Health, instead of guessing a cause.

### Re-adding a source (and why it's safe)

**Before anything is spent, The Curator tells you what pressing re-add will really do.** It keeps a fingerprint of each source, under any file name, and which model read it:

| The file | Your model | What the panel offers | What happens | Cost |
|---|---|---|---|---|
| Changed since last time | any | **Add again & update wiki** | New pages, and sentences mostly new to a page. Nothing already written changes. | A normal add |
| Unchanged | one that has **not** read it | **Read it with &lt;model&gt;** | The same: this is a real second reading. | A normal add |
| Unchanged | the one that read it, and a gap remains (a stub page, no Key Takeaways, a reading that fell short) | **Read it again to fill the gaps** | The gap is filled. Pages with real text stay byte-identical. One extra reading per model. | A normal add |
| Unchanged | the one that read it, before The Curator kept a source's figures, and the source holds figures, code names or tables | **Read it again to keep its figures** | One extra reading adds a Key Facts section and the figures the first reading dropped; nothing already written changes. The dialog says what it will cost before you press, and the batch estimate includes it and names the file. After it, reading it again with this model makes no AI call. | One reading, at the price shown |
| Unchanged | the one that read it, no gap | Nothing to press | Nothing: there is nothing it could change. A missing title or source on the summary is added anyway. | **Free, no AI call** |

**Why the same model gets nothing and another model gets a reading.** Measured on two real sources (7 Nov 2026), reading the file again through the add-only-new rule. The same model added 1,000-2,300 characters a press and found 0-2 of 12 hand-picked facts: it rewords, and never stops. Another model found 5-8 more facts on the first press. Each model reads a given file once, so a wiki cannot grow by pressing again.

**Old text is never overwritten.** If an earlier add of the file failed, the next one counts as the first.

| What could duplicate | What prevents it |
|---|---|
| Summary page | The slug is computed from the source filename, so `report.pdf` always becomes `summaries/report.md`. The second add merges into the existing summary: no second file, and nothing it held is lost. |
| Entity pages (Alice, Google, etc.) | The AI is shown a list of existing entity filenames before it picks slugs, plus `writePage` runs three dedup passes (title-prefix strip, hyphen-normalised match, cross-folder dedup). Same entity = same file = bullets merge. |
| Concept pages | Same mechanism as entities. |
| Index rows | The index is updated programmatically — rows for slugs already mentioned are skipped. |
| Bullets within sections | After every write, `deduplicateBulletSections` removes any duplicates produced by the merge. |

**How to re-add a single source:**

1. Open the same domain's **Add** tab in **Your brain**
2. Drop in the same file again (or browse to it) and click **Add**
3. The Curator recognises it and stops before spending anything: *"**&lt;filename&gt;** has already been added into this domain."*, followed by what a press would do (the table above)
4. Press the button it offers, or **Cancel** to back out. When nothing can change there is no button to spend with, only **OK**

The result panel will show which pages were "updated" vs "unchanged" — you can confirm at a glance that nothing was duplicated.

**New pages that may repeat old ones.** Add does not fold a new page onto an existing one unless the names are spelling variants, because a wrong fold has no in-app undo. It tells you afterwards instead, in one line of the result:

> 6 of 19 new pages have names close to other pages. Compare them under Health.

| | |
|---|---|
| **What it means** | Those pages' *names* look like other pages' names. It does not say they are duplicates: nothing has read them yet. |
| **What it costs** | Nothing, and nothing happens, until you press **Compare** in Health. That press shows its price first. |
| **What changes** | The next comparison in this domain starts with the pairs that touch recently created pages, ahead of older pairs. |
| **When there is no line** | No new page was created, none has a close name, or every such pair has already been answered or dismissed. |

It cannot see a repeat whose name looks nothing like the original (`car` and `automobile`), and the order is kept on this computer only, so a page created on your other computer and backed up here takes its ordinary place. On a large wiki most new pages have a close name somewhere, so expect the line on most adds.

> There is no list of previously-ingested files in the app — re-adding means handing The Curator the file again. The original files live in `domains/<domain>/raw/` on the computer you added them on, if you need to find one.

> In a **batch**, the same check happens at the confirm screen instead: already-ingested files are marked **Skipped** before anything is uploaded, and the **Overwrite existing pages for files already added** checkbox re-includes them.

**To re-add every source in a domain** (after a Curator update with significant add improvements, for example):

```bash
node scripts/bulk-reingest.js <domain>
# e.g.: node scripts/bulk-reingest.js articles
```

There's a 3-second pause between files by default to avoid rate-limit hits on the free tier. Add `--delay=5000` for slower pacing.

---

## 9. Ask your brain

**Ask your pages a question; every answer shows the pages it cites and what it cost.**

The AI answers from the pages of **one domain** only. It numbers the pages it cites: press a number, or the page under the answer, to read it. The cost of each answer stands beside its buttons. Conversations are kept, so they are there tomorrow too.

Open Ask with the **Ask** button on Home, **Ask ‹domain›** on a domain's page, or **Ask a Shared Brain** in Team's brain. The sidebar lists your conversations; the question box stays at the bottom while an answer arrives. If you scrolled up, **End of answer** takes you back down.

### Simple and Pro, part by part

A warning, a cost, a refusal and every task are in both. Pro adds:

| Part | Simple | Pro adds |
|---|---|---|
| **The list** | **New conversation**, **Search conversations**, one row per conversation with its domain and age, and a bin to delete it | **From** (one domain, or all), **Select** to delete several, and message counts |
| **The head** | The domain, the title, **ⓘ**, **Show the map** and **Save ▾** | One line: how many questions, when it started, and about how many tokens of the conversation go with your next question |
| **An answer** | The text with numbered citations, **Cited pages**, then **Copy · Ask again… · Show this answer on the map** and *Cost $0.0021* | The model, the time it took, each cited page's type and how many pages link to it |
| **The question box** | The domain, **Ask** with its price, and one quiet line under it | The **Project**, **Short · Balanced · Long** and the **Model** |

An empty Ask offers an example: **Try: …** puts it into the box and sends nothing.

### The quiet line under the composer

The **Ask** button carries the price of the next question, for example *≈ $0.0010–$0.0086*. The line under the box says what answers it:

> *Answers from your Early Computing pages · runs on Flash Lite 3.5*

**The price is a range** because one answer can send a thousand tokens (a small wiki, the first question) or about twenty-two thousand (a large wiki, a long conversation). On a model that thinks before it answers, read the high end as "at least". **The real cost is on every answer.** A free model says so, and a model without a published price says *price not published*, never $0.00.

The line also names every Pro setting that is not the default, so Simple never runs on something you cannot see: *your pick*, *answers Long*, *scoped to project my-app*. Without an API key it says *add an API key to ask*, and those words open Setup where the key is added. If the model you set is not available, it names the one that will answer.

### Save to wiki

**Save ▾**, beside the title, keeps a conversation. Its menu offers **Save to ‹domain›** with the price on the button, **Save one research page** or **Save the whole conversation**, and, free, **Save this view** (with the map open) and **Copy as Markdown**. What it writes and why the price is a range: [Saving a conversation to your wiki](#saving-a-conversation-to-your-wiki--save-to-wiki).

### How Ask chooses the pages on a large wiki

When a wiki is too big to read whole (more than 50 pages, or more than 60,000 characters of text), an Ask makes **two AI calls**. The first chooses the pages from one short card per page; the second reads them and answers. A small wiki, and a question about pages you selected on the map, need only one.

```
  cards of EVERY page             STEP 1 · planning model            STEP 2 · your answer model
  title · date · how added ─────► picks the pages to read ─────────► reads them ──► answer + numbered
                                  with a short reason for each                       cited pages
  The Ask button prices both steps as ONE range, before you send
  step 1 fails ─────────────────► matching words, and the answer says so
```

- **Which model chooses.** A **planning model**: Gemini 3.7 Flash, Claude Haiku 5.5 or Kimi K2 on OpenRouter, for whichever provider answers you. Your answer stays on the model you chose. **Settings › AI model & keys** says *Pages chosen by ‹model›*; with Pro on you can change it there.
- **Your newest writing, a month, a year.** For *"my latest five articles"* or *"what did I write in October?"* the app itself picks the sources by date and always reads them.
- **While it runs** you see **Choosing pages…**, then *Reading 12 pages…*.
- **The cost** is the total and its two parts: *Cost $0.0018 (choosing pages $0.0009 · answer $0.0009)*.
- **If choosing fails**, the answer says *Pages were chosen by matching words* (or *by date*) with the reason, and still reads real pages. A first call that was billed stays in the cost.
- **How the pages were chosen**, with each page's reason, is in the row *43 of the 50 pages read, not quoted* under the cited pages.

### Which model answers Ask

The default is *Gemini 3.5 Flash Lite*, and the app never changes your model without asking. The **Model** picker *(Pro)* marks the ones that suit Ask with **Recommended for Ask**:

| Model | Recommended | What to expect |
|---|---|---|
| **Gemini 3.7 Flash** | Yes, on Gemini | **23 of 31** test questions fully correct, 8 partly, 0 wrong. About **$0.028** and **24 s** a question |
| **Claude Sonnet 5.5** | Yes, on Anthropic | Level with it on the same test, run through the MCP |
| **Kimi K2** (OpenRouter) | Yes, on OpenRouter | Not measured yet |
| **Gemini 3.5 Flash Lite** (default) | No | Cheaper and faster, less complete: roughly **14 of 31** |

*One measurement on one test set: a comparison, not a guarantee for your wiki.*

An answer from a light model carries one small line: *For the most accurate answers, choose ‹model› for Ask*, with **Choose a model**. That works in Simple too.

### Latest questions and publication dates

For a question about time, Ask uses the first of these dates that a page has:

| Date | Where it comes from |
|---|---|
| **Published** | Recorded when you add a source, **only if the source itself states its date** (a labelled line, the front matter, a byline). A month alone stays a month |
| **Added** | The day the page entered your wiki |

Dates are never guessed, and the answer says which kind it used. Pages added by older versions have only the day they were added, so an old article added last week counts as new. Health's **Add publication dates** fixes that where the page's own text states its date; it is free, shows a preview and can be undone ([§17](#17-wiki-health)).

<a id="what-was-read-for-this-answer-pro"></a>
### What was read for an answer

Press the last row under **Cited pages** (*43 of the 50 pages read, not quoted*, or *What this answer read*). A panel opens, in Simple and in Pro:

- **How the pages were chosen**: by the AI with a reason for each page, by date, by matching words, or *every page fit*.
- **What the AI was given**: pages read (at most 50, about 60,000 characters), titles listed so that it knows what else exists (at most 12,000 characters), and how much of the conversation so far (the last 20 messages).
- **Left out for space**, when a page that matched did not fit. The row under the answer says so too, in both layouts.
- The pages that were read and not quoted; press one to read it.
- **Cost**. Pro adds the tokens and the rates.

The figures were recorded when the answer was written. An answer from before v4.5.0 has none.

### How Ask finds the right pages

On a small wiki, and when choosing by AI fails, Ask finds pages by itself:

1. **A name you mention.** If your wiki has a page for it, Ask reads that page and every summary that links to it. *"List articles by Dr. Tali Rezun"* finds them all, not only those with the name in their title.
2. **Matching words**, over all pages.
3. **What you ask for.** *"Which of these should I write?"* gets a recommendation first; *"list all…"* or *"how many…"* gets a list without doubles; *"my latest…"* is answered by date; everything else gets an explanation. Only your question decides this, not text you paste into it.

Beside the pages it reads in full, the AI gets a list of the titles of the other pages, so it knows what else exists.

### Pin a project, and the answer reads its context too

With Pro on, the **Project** picker in the question box adds one project's context to your questions: its **brief**, its **latest handoff**, the foundations marked **Always read** and whatever else in it matches your question, up to 40,000 characters. It comes on top of the domain's pages and takes nothing from them. With Pro off a pinned project is still used, and the quiet line says *scoped to project my-app*.

- **Ask only reads.** It never changes a brief, a handoff or a document, and it gives the project's text to the model as notes to check, never as orders.
- **It still reads one domain.** If the project's knowledge lives in other domains too, the picker's foot line says so.
- The foot line also says how old the project's last save is and how much of the project the last answer read.
- You can change the project between questions. An earlier conversation opens with the project its last answer used. The pin is kept on this computer, for each domain.

### Best practices for asking questions

- **Name what you mean**: *"What does my wiki say about HNSW vs IVF?"* finds better pages than *"tell me about vector search"*.
- **Say when you want everything**: *"list all"*, *"how many"*, *"name every"*.
- **For a complete list of everything that links to a page**, ask an agent through the MCP: its `get_backlinks` tool returns all of them.
- **A new subject? Start a new conversation.** Earlier messages go along with every question and cost money.

### The composer — Length and Model selectors

In Simple the question box has the **domain** and **Ask**; Pro adds the other three.

- **Domain.** A conversation stays in the domain it began in. Picking another one starts a new conversation there. An empty conversation can still change.
  > **Where does my question go?** To the domain shown in the question box. The **From** filter over the list *(Pro)* only filters the list, with one exception: **New conversation** starts in the domain the filter shows.
- **Project** *(Pro)*: see above.
- **Short · Balanced · Long** *(Pro)*: see [below](#answer-length--short--balanced--long).
- **Model** *(Pro)*: each row has its price per 1M tokens and one plain line. What the marks mean: [§16b](#16b-choosing-your-ai-model).

`Cmd + Enter` (Mac) or `Ctrl + Enter` (Windows) sends. You cannot attach a file here; add it in the domain's **Add** tab.

<a id="the-menu-shows-a-working-set-not-two-hundred-rows"></a><a id="the-keyboard-works-everywhere-now"></a>
**The Model menu shows a short list**: the model you are on, the ones you starred or used recently, and every measured one. **Browse all ‹N› models…** opens the full list with search, a provider filter and a free-only filter; stars are set there. With 24 models or fewer you simply see them all. Your pick is kept in this browser for every new conversation until you change it.

Every menu works with the keyboard: arrows move, **Enter** picks, **Esc** closes, and typing jumps to a name.

#### Ask the same question again, on a different model

**Ask again…** under an answer sends the same question again, in the same conversation, to a model you pick. Each model shows its price, and **picking one sends at once**. Your own model setting stays as it was. Both answers stay, each with its model and cost. The second model usually sees the first answer, so it is a second opinion, not an independent test; the window says which of the two it is.

What you pick here is used for questions only. Adding sources, **Save to wiki** and Health use the model in Settings ([why](#16b-choosing-your-ai-model)).

### Answer length — Short · Balanced · Long

| Setting | What you get | Good for |
|---|---|---|
| **Short** | One to three tight paragraphs, the point first | A quick fact or recommendation |
| **Balanced** (default) | A normal, rounded answer | Most questions |
| **Long** | More depth and more supporting pages | Research, preparing to write |

Your choice stays until you change it.

**Citations.** Each page gets one number, in the order it first appears; the same number stands under **Cited pages** and on the map. If an answer quotes more than 12 pages, the rest are one press away. Something the model cites that is not a page of this wiki is listed apart as an **unverified mention** and cannot be pressed. When an answer quotes an article's Key Facts supplement, the article is the source and its row says *quoted from its Key Facts*.

> **An answer that ends with "⚠ This answer was cut off…"** reached the length limit. What you see is still useful; ask a narrower question for the rest.

### The Ask interface

<a id="the-page-head--domain-title--save-to-wiki"></a><a id="the-composer--domain-project-length-model"></a>
The sidebar with your conversations, the head with **Show the map** and **Save ▾**, the conversation itself, and the question box.

![The Curator's Ask view in an older version, on the demo domain Early Computing: the list of conversations at the left, the question What linked the Analytical Engine to the stored-program computer, its answer with numbered citations, the cited pages under it, and the question box at the foot.](images/curator-chat.png)

*This picture is from before v4.5.0. The parts are the same; their places and names are as described here.*

#### One conversation list, across every domain

Every conversation of every domain is in one list, newest first, under **Today**, **Yesterday**, **Previous 7 days** and **Earlier**. A row has the title, the domain's colour and name, and the age. A small hollow square with a name says which project the last answer used. Press a row to open it in its own domain.

<a id="the-one-row-action-rule"></a>
> **Deleting a row** works the same in every list of the app: a plain grey bin that is always visible, then a question. Red appears only on the confirming button.

<a id="save-to-wiki-and-what-it-costs"></a>
### The Map beside Ask *(Map)*

**The Map** draws your pages in 3D beside the conversation and lights the pages an answer read and quoted. It answers one question: *which of my pages is this answer built on, and how do they connect?* It costs nothing: no extra AI call.

**Show the map**, in Ask's head, opens it; **Hide the map** or its ✕ closes it. The conversation narrows to one column, and the list folds away while the map is open. **Show this answer on the map** under any answer does the same for that answer, also for older ones. **Full screen** fills the window; **Esc** leaves it. The app remembers on this computer whether you want the map open.

```
 ┌ rail ┬──── conversation ───────────┬─────────────────── the map ──────────────────────┐
 │      │ Koji and miso               │ Map · the answer's pages                         │
 │      │  [Hide the map] [Save ▾]    │ 50 pages read, 8 quoted · in ● Fermentation      │
 │      │ …answer with ① ② ③…         │        [Connect two pages] [Clear the map] ⤢ ✕   │
 │      │ Cited pages · 8 quoted      │        ③──④     ①                                │
 │      │ ① Notes on Wild Miso        │       ②  ╲     ⑤ (dashed ring: stands alone)     │
 │      │ ⑤ Haloth Field Notes        │   ⑥───⑦                                          │
 │      │   stands alone              │ what the marks mean             small overview   │
 └──────┴─────────────────────────────┴──────────────────────────────────────────────────┘
```

**One numbering.** ③ on the map is number 3 under **Cited pages**. A page that was read but not quoted glints without a number. A quoted page that no link joins to the others has a dashed ring and says *stands alone*. A page quoted only from its title is said beside the count: *50 pages read, 8 quoted (1 from its title only)*.

#### Answer focus

| On the map | What it means |
|---|---|
| **Lit, with a number** | The answer **quoted** it |
| **Lit, no number** | The answer **read** it but did not quote it |
| **Half-lit** | An **earlier** answer in this conversation quoted it |
| **Faint** | Every other page |

While an answer is written the map holds still. When it is finished it moves once, so that every quoted page fits. At most 12 quoted pages carry a title; the others show theirs when you point at them, and every one is under **Cited pages**. Press a number to read the page.

**Answers in this conversation**, in the map's head, lists your earlier answers; **Back to latest** returns to the newest.

**Connect two pages** finds how two pages link. Pick both; a list says each step. If the path goes through two domains, it uses a page with the same name in both. This is free and worked out on this computer. Only **Ask about this link** costs something, and its price is on the button.

**With no answer lit**, the map shows your whole brain: a dot for each page in its domain's colour, a faint line for each link.

**When the map is not there yet**, a card in the middle says why: *Preparing your map…*, *Arranging your map…*, what it waits for (a source being added, a backup), *No pages to show yet*, or *The map could not be prepared* with **Try again**. Your answers and their cited pages are not affected. Pages written after the map was arranged are counted: *1 quoted page is not on the map yet*. Drawing on a real Windows graphics card was **not tested**.

#### Moving around the map

| You do | The map does |
|---|---|
| **Drag** | turns the map |
| **Right-drag** or **Ctrl/⌘-drag** | moves it sideways |
| **Scroll** or **pinch** | zooms to the point under the pointer |
| **Point at a dot** | a card with the page's title, domain, type, how many pages link to it, and its first line |
| **Click a dot** | lights the pages one link away; its card has **Open** and **Ask about this page ›** |
| **Double-click a dot** | flies to it |
| **Double-click empty space**, or **Esc** | one step back |
| **− / +** | zoom |

Titles appear as you come closer. The line at the top (**Whole brain › Fermentation › Wild Miso**) takes you back out. **Clear the map** takes the answer off it.

**With the keyboard** (Tab to the map): arrows move between the named dots, **Enter** opens a page, **Shift + arrows** turn, **+ / −** zoom, **0** shows the whole brain.

#### Select and ask

Ask about exactly the pages you point at, instead of the whole domain.

1. **Select.** Press **Select** (or **S**) and drag around pages, or **Shift-click** single ones. Shift adds, ⌥ removes, **⌘Z** undoes. The card beside it also offers the answer's pages, the pages read but not quoted, their links, and **Add pages…** by title. Selecting is free.
2. **Read what will be sent.** The question box shows *18 pages from the map* with a suggested question that you can change, and one honest line: *All 18 read in full*, or *31 read in full · 2 in part · 87 by title only*. **Edit** lists the pages. Pages of another domain are named, not read.
3. **Ask about 18 pages** is the one button that costs money, with its price. At most 200 pages at once.

The question reads only the pages you selected, so the answer may say that they do not cover something. It may still refer to an earlier answer of the conversation; such a page is marked *from the earlier answer, not in your selection*. The selection stays for follow-up questions until you remove it.

#### Layers

**Layers** (or **L**) chooses what the map marks. **Research** is the quiet default: the answer, its links and titles. **Everything** turns all marks on. Your own mix is called **Custom**, and the map's head says so; **Save to wiki** there brings you back to Research.

| Layer | What it marks |
|---|---|
| **Titles** · **Links** · **Domains** | names as you zoom; the answer's links or all of them; domain names and counts |
| **Read, not quoted** · **Earlier in this conversation** | pages the answer read; pages earlier answers quoted |
| **Summaries** · **Entities** · **Concepts** | switch a type off and it turns faint, never gone. **Only** keeps one |
| **Shapes** | ● entity ▲ concept ■ summary |
| **Most linked** · **Nothing links here** | the pages others link to most; pages with no link to them |
| **Added recently** | this week or this month, from the date inside the page |

Quoted pages and your selection are always shown. Your layers are remembered on this computer.

<a id="save-to-wiki-1"></a>
**Keeping what you found.** **Save ▾** in Ask's head is the one place: while the map is open it also offers **Save this view** (the selection, the layers and the answer, kept with the conversation; at most 20). A saved page joins the map in a moment, marked *new*; its card offers **Open** and **Show on the map**.

#### The light map

The map follows the app's light or dark theme. This is not the same as **Light** below, which draws less.

#### How much the map draws on this computer

The map draws only while something moves, and not at all while the window is hidden. If this computer cannot keep up, or runs on battery, it draws less by itself and says so: *Running lighter on this computer*. The pages and numbers are the same on every level.

**Settings › General › Map beside Ask**, for this computer:

| Choice | What it means |
|---|---|
| **Auto** (default) | Full when this computer keeps up, else Light |
| **Full** | A moving 3D map with glow |
| **Light** | A simpler map, or a still drawing when even that is slow |
| **Off** | No map. Ask says *Map is off · Turn on in Settings* |

### Starting a conversation

1. Press **Ask**.
2. Check the domain in the question box.
3. Type your question and press **Ask**. The price is on the button.

No domain yet? Ask says *Nothing to ask yet* and takes you to the place where you create one ([§10](#10-manage-your-domains)).

### Watching the answer arrive — streaming and the thinking region

The answer is written out in front of you. What you see on the way:

<a id="what-you-see-stage-by-stage"></a>

| On screen | What happens |
|---|---|
| **Choosing pages…**, then *Reading 12 pages…* | Only on a large wiki |
| **Thinking…** with a clock | The model has the question and has not written anything yet |
| **Answering…** | The text appears as it is written. In Pro, *Thought for 57s* when the model showed its thinking |

**Stop** ends it and gives you your question back; nothing of that answer is kept, but your provider may still bill what the model had already written. You can go to another page meanwhile: the answer goes on and is there when you return. If it fails halfway, nothing is saved. There is no percentage, because nobody can know how long an answer will be.

<a id="why-the-thinking-part-matters-more-than-it-sounds"></a><a id="three-honest-limits"></a><a id="other-things-that-stayed-true-and-one-that-changed"></a>
**Seeing the model think** *(Pro)*. Some models think for most of the time: one that The Curator offers spent 86 to 91% of a 45 to 99 second answer thinking. With Pro on you see its last lines while it does; **Show all** and **Show reasoning** open them. Only models through **OpenRouter** send these notes as text. Claude sends them encrypted and Gemini not at all, so there you see only the clock. The notes are not part of the answer and are never saved. Streaming does not make an answer faster or cheaper; for that, pick a faster model.

#### Copying a question or an answer

**Copy** under an answer, or the small icon under your question, copies the text as Markdown, with its citations. If your browser does not allow it, the button says so.

#### What the cost figure means

*Cost $0.10* is the cost of **that one answer**, not of the conversation. Press the row *What this answer read* (or *43 of the 50 pages read, not quoted*) for the details; Pro adds the tokens and rates there.

- **Thinking costs money too.** On models that think, the hidden thinking is billed as output. That is why the same question can cost much more on one model than its price suggests.
- **Later answers cost more than earlier ones**, because the conversation so far goes along each time. For a new subject, start a **New conversation**.

### What a good reply looks like

```
Retrieval-Augmented Generation (RAG) combines a retrieval step with
generation, so the model grounds its answer in real documents ①.

The key advantage over fine-tuning is that you can update the knowledge
base without retraining the model ②.

Cited pages · 2 quoted
① RAG        ② The RAG paper
```

The numbers tell you exactly which page each claim came from.

### Multi-turn memory — and its two real limits

You can ask follow-up questions, and the conversation is saved by itself. It travels to your other computers with Backup. Two limits:

1. **Only this conversation.** Ask never reads your other conversations. If one matters, save it to your wiki; then every later question can find it.
2. **Only its recent part.** The last 20 messages, about 10 questions and answers, go along. A very long conversation loses its own beginning.

And it never sends your whole wiki, only the pages that fit best ([above](#how-ask-chooses-the-pages-on-a-large-wiki)). Very long pages may be sent in part: the opening, the Key Facts and the parts that match. Your pages are never changed by this.

For context that survives across sessions and computers, see [working state](#13b-working-state--carrying-context-between-sessions).

### Managing conversations

- **Open** one by pressing its row.
- **Find** one with **Search conversations**. It reads the messages, not only the titles, in every domain. **Esc** clears it. If you type a question there by mistake, it offers **Ask this in a new conversation** and moves your text to the question box; it does not send it.
- **Delete** one with the bin on its row. With Pro on, **Select** lets you tick several. **This cannot be undone**: a deleted conversation does not go to the trash, and the next backup removes it from GitHub and your other computers too. Pages you saved from it stay.

### Good questions to ask

- "What is [concept] and why does it matter?"
- "What are the key differences between [X] and [Y]?"
- "How does [idea from one source] connect to [idea from another source]?"
- "Who are the main people mentioned in my notes on [topic]?"
- "Summarise everything I know about [topic]"
- "What have I learned about this topic over time?"

> The AI only answers from your wiki. If you have not added anything about a topic, it says so.

<a id="compiling-a-conversation-to-your-wiki-v250"></a>

### Saving a conversation to your wiki — Save to wiki

A conversation is not part of your wiki. **Save ▾** turns it into pages that every later question, and every agent, can find. *(Until v4.5.0 this was called **Compile to Wiki**.)*

1. Ask at least one question. **Save ▾** appears beside the title.
2. Open it. Each choice has its price on its button:

   | In the menu | What it writes |
   |---|---|
   | **Save to ‹domain›** | The suggested choice: the whole conversation, or one research page when you asked about pages selected on the map |
   | **Save the whole conversation** | A summary page, and entity and concept pages for what the conversation established |
   | **Save one research page** | One summary page, linked to the quoted pages |
   | **Copy as Markdown** | Nothing: questions, answers and sources go to your clipboard. Free |

3. Press one. **That press spends the money**; there is no second question, because the price is on the button. Only when the cost could not be estimated does the app ask first.
4. A card in the conversation shows the progress, usually 15 to 45 seconds, and then how many pages were created and updated and what it cost.

You can go on asking meanwhile. The conversation itself stays in your list.

#### What it costs, before it costs it (v3.27.0)

The estimate is made on this computer, free, without any AI call. It is a range because the input can be measured but nobody knows beforehand how much the AI will write. In eleven measured saves the real bill was always inside the range, usually near its low end.

**What drives the price is the size of your wiki, not the length of the conversation.** The AI gets a list of the pages you already have, so that it links to them instead of making doubles. The same short conversation needed more than twice the input on a domain with 180 pages as on a fresh one.

| The menu says | What it means |
|---|---|
| A price range | The normal case |
| *free* | Your model costs nothing |
| *The cost could not be estimated: you are asked before anything is spent* | No published price, or no estimate. **Your provider may still bill you** |
| A line about an API key | There is none yet. Add one in **Settings › AI model & keys** |
| A second model and its price | If your model is unavailable, this one would do it |

**What gets written**

- **One summary page**, named after the conversation, with the date.
- **Entity and concept pages** for what was central, new or added to existing ones *(whole conversation only)*.
- The links between them, the entry in the page list and a line in the wiki's log.

**The same conversation twice.** If nothing has changed, the app refuses and says where it was saved: *Already saved to summaries/…* That is not an error. Ask one more question and you can save again; that makes a new summary page beside the old one. To start over, delete the page it names from the domain's folder.

**A very large conversation.** If the AI runs out of room, The Curator tries again with fewer, broader pages, then with the summary page only, and the card says which. If even that does not fit, split the discussion by topic. A conversation too long for the model to read is refused before anything is spent.

**Good uses**: a brainstorm whose conclusions you want to keep, a research thread, meeting notes you pasted in, the reasons for a decision. One clear topic per conversation gives the best page.

---

## 10. Manage your domains

**A domain is a topic: you add sources, The Curator writes them into linked pages.** Each domain
has its own wiki, its own AI schema, its own conversations and its own cluster in Obsidian's graph.

### The Domains view

Click **Your brain** in the rail. The panel beside the rail lists every domain under a **KNOWLEDGE**
heading, one row each:

| | Simple | Pro |
|---|---|---|
| **A row** | The domain's identity dot, its name, *"312 pages · 2 days ago"*, and its health mark on the right: **◆ N** (choices wait) or **✓** | + the last write on a third line (*"Added · Lumina Project Overview"*) |
| **RO** badge | A read-only Shared Brain | The same |

The marks a row can carry answer different questions:

| Mark | Question it answers |
|---|---|
| The **coloured dot on the left** | Which domain is this? (identity — each domain keeps its colour) |
| The **age** | How current is it? (in words; the row has no ring or clock glyph) |
| The **health mark on the right** | Does anything wait for my decision? — drawn by Health ([§17](#17-wiki-health)): **◆ N** when choices wait, **✓** when no choice and no free repair waits, a neutral **○** otherwise (free repairs only, not checked yet on this computer, or checked before the wiki last changed — never shown as healthy) |

The last scan of each domain is kept on this computer (never backed up), so after a restart a domain
you scanned yesterday still shows its result, and a result from **before the wiki last changed** is
never shown as a current count. The domain page's state line says the same in words (*"Health not
checked yet"*, *"3 choices wait at the last check"*).

The foot of the list holds **Use your brain in AI apps**: which apps on this computer are connected, and Claude & ChatGPT on your phone and the web. Each row opens its steps in Setup ([Connect an AI app](#connect-an-ai-app-your-brain)).

Above the list is **New domain**. With no domain yet, the page itself shows the [three ways to begin](#your-brain-is-empty-three-ways-to-begin); to
point the app at another `domains/` folder later, use **Settings › Knowledge folder**
([§16](#pick-the-folder-that-contains-your-domains)). Click any row to open that domain.

### What a domain's page shows you

The top of the page is the same in both layouts:

- the kicker **Your brain / Domains**, the domain's **identity dot**, its **name** and an **ⓘ**
  that says what a domain is (on a read-only copy, what a read-only copy is; **Esc** closes it);
- **one state line**, from real state, every figure with its unit: *"312 pages from 53 sources ·
  last added 2 days ago"*. A read-only copy says *"a read-only copy of a Shared Brain"* and never *last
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
  skipped); *N projects* opens **Agents' brain**. A read-only copy's line reads
  **Comes from** its Shared Brain. Nothing to say: no line;
- **Ask ‹domain›** (a secondary button), which opens Ask already scoped here;
- **···**, a menu with **Rename…**, **Projects…** (this domain's project list, to create, rename or
  delete one), **New project…**, **Shared Brain…** (Team's brain: this domain's Shared Brain page
  when it is in exactly one, else the list), **Join a Shared Brain…** and **Start a new Shared
  Brain…** (Team's brain's **Start or join** drawer, on that door) and **Delete…** (their confirmations are
  [below](#creating-renaming-deleting)). A read-only copy has no New project or Join / Start.

Then the **tabs**, the same three in Simple and Pro:

| Tab | What it answers |
|---|---|
| **Add** | How do I add to it? (not on a read-only copy: a read-only copy cannot be added into) |
| **Pages**, with the page count | What is in it? |
| **Health**, with **◆ N** when choices wait | What needs my decision? |

**Pages opens first.** An **empty** domain opens on **Add**. The tab you last chose is remembered on
this computer and wins when you come back. Under the panels Simple keeps one quiet line —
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

The tab opens with its **picture**, then the list:

```
WHAT IT HOLDS                                        │ SOURCES ADDED · 12 WEEKS
███████████████▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░                     │ ▁ ▃▁  ▅▂ ▁  ▃▁▁▂
Entities 141 pages · Concepts 118 pages ·            │ 33 sources in 12 weeks ·
Summaries 53 pages                                   │ newest 2 days ago
```

- **What it holds** — one bar in shades of the brain's violet (never the page-type colours), with
  each kind's name and count.
- **Sources added · 12 weeks** — one bar per week, read from the domain's `log.md` (one entry per
  source you added; a compile or a repair is not counted), with *"33 sources in 12 weeks · newest
  2 days ago"* under it. An older server that cannot say draws every week as *not known*, never 0.

| | Simple | Pro |
|---|---|---|
| **Find** | A search box, and **All · Entities · Concepts · Summaries**, each with its count | The same, plus **Domain files** and the lens below |
| **The list** | One row per page, **newest first**: its title, a plain **kind** tag (*Entity*, *Concept*, *Summary*), one figure (*from 4 sources*, *23 links in*, or for a Source *links to 9 pages*), and when its file changed (*"changed 2 days ago"*). A **Source** row also shows its **original file** (*turing-1936.pdf*). Under a type chip (*Concepts*, say) every row is that type, so the kind tag is not drawn | A table: **Page · Type · Path · Links in · Links out · Size · Changed** (no Type column under a type chip). Press a column's head to sort; **Columns** hides or shows any column but Page, and stays open while you pick |
| **The picture** | What it holds, Sources added | + the pages' size (*2.4 MB of pages*) |

**Every row opens the page in the reader on the right**, in both layouts. A Source's reader shows
its original file at the top (*RAW turing-1936.pdf*, with **Reveal in Finder**), or says it is not
on this computer — originals are never backed up. *Links in* counts the other pages that link to this
one; *Links out* counts the distinct pages it links to; *from N sources* counts the Sources that
link to it.

On a large domain the first **150** matching rows are drawn, with *"150 of 3,410 · Show more"* under
them; each press adds the next 150, and typing a search or changing the kind starts again at 150.
When the domain holds `.md` files outside the three page folders, a line under the list says so —
*"3 other files in this domain are not in this list (they are not in the three page folders)."* — in
both layouts, so the Pages count and the list never disagree without a reason.

**Domain files** *(Pro)* — everything in the domain that is
not a wiki page, **read-only**:

| Kind | What it is |
|---|---|
| **Domain schema** | `CLAUDE.md`, the instructions the AI follows when it adds into this domain |
| **Wiki file** | `wiki/index.md` and `wiki/log.md`, the two files the app keeps up to date |
| **Original source** | Each file in `raw/` — the original of something you added |
| **Other note** | Any other `.md` under `wiki/` that is not one of the listed pages |

Columns: **File · Kind · Size · Changed**, sortable. A row opens the file in the reader, read-only: a
PDF shows its text, a binary file is refused rather than shown, and a long file is cut at 200 KB
with the reader saying so. Under the table: *"Original sources stay on the computer that added them;
they are not backed up."* In Simple, a Source row's original is the way to an original; the schema,
index and log are Pro's (and in the domain's folder, plain markdown).

### The Pages tab — Wiki · Foundations · All

*(Pro.)* Above the Pro table, a lens chooses **which kind of document** the table lists:

| Lens | Lists |
|---|---|
| **Wiki** | What the model compounded from your sources — entities, concepts and summaries |
| **Foundations** | What the domain holds *about the work*: each project's brief, each work-stream's latest handoff, and its foundations |
| **All** | Both, in one table |

The ⓘ beside the lens says what each kind is. The lens is remembered for the whole install.
A wiki page and a handoff are different
kinds of thing — one accumulates, one supersedes — which is why they are not one list by default.
See [the three kinds of context](#the-three-kinds-of-context-it-carries).

### Health

The domain's **Health**: a ring that counts your pages (fine · in a free repair · waiting for
your choice), then **one list** — **Free repairs**, **Your choices**, **Not checked yet** — and two
quiet rows, **Recent changes** (undo for 30 days) and **Left as is**. Every row opens the right-side
drawer; every AI button wears its price. See [§17](#17-wiki-health). The tab's badge is the number
of choices that wait (◆). Pro draws the same list as one table. Its outcomes are never Pro-only.

### Shared Brain

A domain's Shared Brains now live in **Team's brain**: the domain's **Goes to** links
open the Shared Brain's own page there (with Send's priced confirm open when pages wait), **··· ›
Shared Brain…** opens it (or the list when the domain is in none or several), and **··· › Join a
Shared Brain…** / **Start a new Shared Brain…** open Team's brain's **Start or join** drawer on that
door, turning Shared Brain on in the same press when it is off. Everything the old panel did —
Send, Get updates, Combine, Invite, the GitHub token, Leave, and for an admin the members and the
admin code — is on that page. See [§15b](#15b-shared-brain).

### Projects inside a domain

*New in v3.48.0.* A domain is where **knowledge** lives. A **project** is a thing you build with
that knowledge, and a domain can hold as many as you like — so two builds can share one wiki
without sharing one set of agent handoffs. The full model, and when to reach for which level, is
in [§13b](#one-domain-one-project-or-one-more-work-stream).

The **Projects** panel on a domain's page (*since "Your brain": open it from **··· › Projects…** or
**··· › New project…**, with **‹ Back to ‹tab›** at its top; **N projects ›** in the header
goes to **Agents' brain** in the rail instead*) lists each project as one row: its name, whether its
brief is written, and when it was last saved to. Press a row to open that project in
**Agents' brain** in the rail. A domain where nothing has been saved and no brief written yet lists
**nothing** — there is no project to describe until one of those exists — and **New project** under the
list creates one.

**Renaming, deleting and copying live in Agents' brain** (v4.20.0), in one small **···** menu: at the
right end of each project in the list (it shows when you point at the row or reach it with Tab, and
always on the project you have open), and beside the project's name on its page. Six controls:

| Control | What it does |
|---|---|
| **New project** | Here under the list, and in **Agents' brain**. Give it a name; the domain under it is filled in and only says where the project is stored: your agents can use other domains too. The brief and the documents can wait. The name uses lowercase letters, digits, dot, hyphen and underscore |
| **Edit the brief** | Not on this tab: open the project (press its row) and edit its **Brief** in **Agents' brain**. The brief is the **one** part of agent memory the app writes; the handoff and the journal are still written only by an agent ([§13b](#what-it-does-not-do)) |
| **Rename…** | Gives the project another name; its handoffs, documents and settings come along. Nothing is lost on the way: an agent that still says the old name opens the same project, and what another computer saved under the old name joins it with the next backup. If the project's code folder still names the old one, the project shows that as a need and Setup shows the change before it makes it. Refused: a name that is taken, and a **Team project**, which keeps its name while people work on it together |
| **Delete…** | Removes the project's brief, documents, handoffs and journals from the project list. It asks you to **type the project's name** to confirm. Since v3.73.0 the folder is **moved** to `.curator-trash/projects/`, not erased — restore it from **Settings → [Trash](#trash)** (v3.76.0), with its code folder on this computer (v4.21.0) — and if you back up, GitHub and your other computers follow. Its code folder is never touched: the message after the delete says what The Curator left there. If an agent on another computer saves here before that computer has heard of it, that one handoff comes back as a project with this name |
| **Copy marker line** | Puts one line on your clipboard — always `domain/project`, `acme/acme` included for a domain's own project — to paste into a `.curator-project` file at the root of the repository this project is about. An agent that starts in that folder then knows which project it is in without asking ([§13b](#resuming--the-one-line-to-learn)) |
| **Copy agent instructions** | Puts the short section for `CLAUDE.md` or `AGENTS.md` on your clipboard, with this project's names filled in, so that an agent opens the project first. Setup writes it for you; this is for pasting by hand. It matters: measured, an agent on Claude Code saved in **0 of 4** headless runs with the skill alone and **3 of 4** with it ([§13b](#making-sure-your-agent-actually-does-it)) |

**After you create a project** here, a card under the form leads to [Setup](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do), which connects your agents to it.

**One project on that list cannot be renamed or deleted: the domain's own** — the one named after
the domain itself, which is where a domain's state lives when you have not made any other project,
and where it lived before v3.48.0. Its folder **is** the domain's state root, so renaming it would
sweep every other project in that domain into the new name, and deleting it would take all of them
with it. In its **···** menu the two entries are therefore grey, with the reason under them: it is
renamed or deleted with its domain, in Your brain. **Copy marker line** and **Copy agent instructions** work on it
as on any other, and its brief is edited in **Agents' brain**, as every project's is. You can still empty it: delete its handoffs.

A domain that had agent memory before v3.48.0 shows **one** project, named after the domain
itself. Nothing was moved to produce that, and nothing ever will be: that is where a domain's own
project lives permanently, for a tree written today as much as for one written last year, so the
old files keep working on any other computer of yours that has not been updated yet.

Every project is **plain markdown** under the domain's own `state/` folder — nothing binary, no
database — so it opens in any text editor and travels with the domain like any other file. That is
also why **Backup carries it**: pushing or pulling a domain moves its projects along with
the wiki, in the same commit, with no separate step.

### Creating, renaming, deleting

- **New domain** — give it a **Name**, an optional **Description**, and pick a **Template**: **Generic** (a balanced starting schema, the good default) · **Tech** · **Business** · **Personal**. The template writes the domain's starting schema, which tells the AI how to categorise what you add — you can edit it later. Nothing is written until you click **Create domain**.
- **Rename** — **··· › Rename…** changes the display name immediately. The folder name is chosen by the server and only changes if your new name produces a different one; wiki pages, conversations, and Obsidian links are preserved either way. A **read-only Shared Brain cannot be renamed** — its name is not yours to set, it comes from the Shared Brain it read-only copies, and its folder name is also what marks it as a read-only copy — and the app says so instead of letting you try. There is no rename control on the Shared Brain page either; the name changes when the group's does.
- **Delete** — open the domain and choose **··· › Delete…**. The confirmation counts what goes with it — its pages, its projects (briefs, handoffs and save history), its saved conversations and its sources — and names where it will go. Type the domain's folder name exactly as shown beside the box (for example `projects`); **Delete domain** stays disabled until it matches.

*Since v3.73.0,* a deleted domain is **moved to The Curator's trash, not erased**: a hidden `.curator-trash` folder in your Curator data folder. The message after the delete shows its full path.

**To bring it back, open Settings → [Trash](#trash) and press Restore** (v3.76.0) — for a deleted domain or a deleted project alike. It never overwrites: if the name is taken now, it offers to restore under `<name>-restored` instead. Moving the folder back by hand still works, and the [Trash](#trash) section says how. Nothing empties the trash automatically.

If Backup is on, a delete still reaches GitHub on your next Backup, and from there your other computers. The trash copy exists only on the computer where you deleted it, and sources are never sent to GitHub, so for them the trash holds the only copy.

If one of these is refused because something else is writing to that domain right now (adding a source, a backup, an MCP write), you get a clearly-marked **"Not done — the server refused this."** message in the same card — not a silent failure. Wait for the other operation to finish and try again.

Changes are reflected everywhere in the app and in Obsidian instantly — no restart needed. If back up is configured, run **Back up now** soon after a rename or delete so your other computers stay consistent.

> 📖 **Going deeper?** The full reference — schema anatomy, manual setup, custom templates for History / Health / Legal / etc., and (importantly) **how domains relate to each other** (siloed by default, accidental Obsidian edges, the four-level model) — lives in **[docs/domains.md](domains.md)**.

---

## 11. Read a wiki page

Reading a page is not a place you navigate to — it's an **overlay** that opens over whatever you were doing, and closes again. There are two ways in.

**From an answer in Ask.** Press a citation's number, or the page under **Cited pages**. The page opens immediately, so you can check the claim without losing the conversation underneath.

**From a domain's page list.** Open **Your brain**, pick a domain and open its **Pages** tab
([§10](#pages)). Simple lists the wiki's pages by title, with a search box and **All · Entities ·
Concepts · Summaries**; Pro lists them in a table with their path, links and size, and its
**Wiki · Foundations · All** lens adds the briefs, handoffs and foundations agents keep
([§10](#the-pages-tab--wiki--foundations--all)). **Every one of them opens in the same reader** —
a wiki page, a brief, a handoff or a foundation. There is no second way to read a page in
this app, and that is deliberate. Very large lists draw 150 rows at a time, with **Show more**
under them.

### Inside the reader

The overlay shows the page's path across the top, its title, a coloured type badge (`entity` / `concept` / `summary`) and any tags, then the page body **rendered as proper Markdown** — headings, bold, lists and code appear styled, not as raw `##` and `**` source. Below the body is a **BACKLINKS** list of every page that links to this one; **click a backlink row and the reader loads that page**, so you can walk the graph without leaving the overlay.

**To close it:** press **Esc**, click the dimmed area outside it, or click the **✕**. It also closes on its own the moment you click anything in the rail — an overlay never survives a change of view. If you typed something into it, it asks before it throws that away.

> `[[wikilinks]]` inside the page body are highlighted but **not clickable** in the reader today. Use the backlinks list, or open Obsidian, to follow links forward.

For a much richer experience — including the interactive knowledge graph — use Obsidian (see the next section).

### Finding the original document behind a summary

Every summary page is a lossy rendering — the AI kept what it judged important and left the rest behind. The Curator records where each summary came from, and there are two ways to get back to that original.

**From Claude, via the MCP server.** Say *"check the actual source for that figure"* and Claude calls `get_raw_source` to pull the extracted text of the original file. This works today and is the better route — see [§13 Option C](#option-c--my-curator-mcp-frontier-model-research-plus-writes-from-v252).

**In the app.** Open a summary page — from a domain's page list, or by clicking a citation chip in a conversation answer — and a small bar appears above the content showing the original filename, its size, and a **Reveal in Finder** button that opens your file browser with the file selected.

**Seeing "the original file isn't on this computer" is normal, not a problem.** Sources (the PDFs, `.txt`, and `.md` files you originally dropped in) are deliberately never backed up — only your wiki pages are. So on any computer other than the one you added a document on — including right after a Backup pull, or on a Shared Brain — this is the expected state, not a sign anything is broken or lost: your wiki page and everything it says are completely unaffected. The Curator still tells you what it knows — the filename, size, and when it was added — so you can go find the file again if you need it, even though it can't open it from here.

A few other things you might see instead of the file:

- **"Built from a web page, not a local file"** — some summaries came from a web article rather than an uploaded document; the source is shown as plain text (never a clickable link — The Curator never fetches or previews it).
- **"The recorded source can't be opened"** — rare. Covers a couple of edge cases (the recorded filename isn't a real file anymore, or points somewhere The Curator won't follow) where there's nothing useful to open.
- **Nothing at all** — most summaries you compiled from a conversation, or added before this feature existed, simply don't record a source and show no bar. That's expected too.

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

The more documents you add, the richer the graph becomes.

### Activate graph colors (one-time setup)

Every wiki page now contains a **type tag** in its metadata (`type/entity`, `type/concept`, `type/summary`). You can tell Obsidian to use these tags to automatically color-code every page in the graph.

**You only need to do this once.** After that, every future add automatically colors new pages — no manual work.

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

**Pro tip — keep `index.md` out of the graph (v3.83.0):** a complete `index.md` links to every page in the wiki, so it shows up as one huge hub and the **Pages nothing links to** toggle stops showing anything as orphaned. In the Graph View's filter box type `-file:index`. (The Curator's own Health ignores `index.md`, so it still tells you which pages are truly orphaned.)

**Pro tip — page size:** In the same Graph View gear panel, find **Node size** → set it to **Linked mentions**. Pages with more connections grow larger, making your most-connected concepts and entities visually prominent.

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

They share the same files — there is nothing to back up or export.

```
The Curator app          Obsidian
(localhost:3333)          (desktop app)
       │                       │
       │   Both read/write     │
       └──► domains/ folder ◄──┘
```

**The intended workflow:**

1. Use **The Curator app** to add documents and ask questions
2. Open **Obsidian** to visually explore the knowledge graph, browse pages, and manually add your own notes

You can have both open at the same time. When you add something in the app, switch to Obsidian and press `Ctrl/Cmd + R` to refresh — the new pages appear instantly.

### What about my existing wiki files?

If you already had wiki pages before this update, those older files do not yet have the structured metadata (YAML frontmatter) needed for graph coloring and Dataview queries. They will appear as uncolored pages in the graph.

**To update existing pages, simply re-add the same source file:**

1. Open **Your brain**, pick the domain, and open its **Add** tab
2. Drop the same original document in again (PDF, txt, etc.)
3. The app detects it has been added before and tells you what a press would do. An unchanged file read by the same model has nothing to add, and costs nothing; a changed file, or another model, adds to the existing pages rather than duplicating them

Re-adding is safe — it adds to what already exists. Pages that get updated will gain the YAML metadata and immediately appear colored in Obsidian.

> **Tip:** If you have many existing files and don't want to re-add them manually, you can skip this step. The old pages still appear in the graph as uncolored pages, and all new adds going forward will be colored automatically.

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

A healthy knowledge network passes this test: open any **concept** page, set the local graph depth to 2. You should see the concept connected to multiple summaries *and* multiple entities. If a concept connects to only one or two things, you need to add more sources that reference it.

**The check for pages nothing links to:** In Obsidian's Graph View, zoom out and look for dots floating alone with no connections. Every page should have at least one `[[link]]`. Your goal is zero pages nothing links to — The Curator actively cross-references all pages during add.

---

## 13. Three ways to talk to your knowledge (Ask · Obsidian · MCP)

All three read the same folder of plain files. Each is best at a different kind of question.

| | Use it when you want to |
|---|---|
| **Ask**, in the app | get an answer with its sources, and ask on |
| **Obsidian** | see everything as a graph, browse and edit pages by hand |
| **An agent through the MCP** | let a strong model (Claude, Codex, a local one) research your wiki, write into it, and carry on a project |

### Option A — The built-in Ask

Ask a question of one domain and get an answer that cites its pages. The conversation is kept. It runs on a low-cost model unless you choose another ([§9](#9-ask-your-brain)).

### Option B — Obsidian graph

Open your knowledge folder in Obsidian to see clusters and connections, and to edit pages ([§12](#12-see-your-knowledge-graph-in-obsidian)).

### Option C — My Curator MCP (frontier-model research, plus writes from v2.5.2+)

**My Curator** is a small program on your computer that your AI agent starts. The agent can then:

- **research your wiki**: search, follow links in both directions, compare domains;
- **read the original document** behind a summary, as text, when you ask it to check a figure (only on the computer that has the file);
- **write to your wiki**: *"save what we discussed to my wiki"* makes a summary page and the pages around it, through the same checks as **Save to wiki**;
- **repair your wiki**: *"check my wiki for problems"*; it asks before a merge that deletes;
- **go on where another agent stopped** ([§13b](#13b-working-state--carrying-context-between-sessions)).

It has **25 tools: 17 that read and 8 that write**. Seven of them are about projects, not pages.

**Which AIs can use it:** every agent harness that can start a local MCP server, with all 25 tools. Claude and ChatGPT on your phone and on the web cannot start a program on your computer; since v4.21.0 they can **read** your brain (13 of the read tools) through **Claude & ChatGPT**, a small server of your own on Cloudflare that reads your last backup ([§15c](#15c-your-brain-on-your-phone-claude--chatgpt)). Everything else stays on your computer, except what your agent itself sends to its model.

#### Connecting your tools

**Setup › Connect your AI agent** ([§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)) connects the Claude app, Claude Code, Codex, Antigravity and OpenCode with a press, and any other with one prompt. Restart the agent harness afterwards, not The Curator.

> 📖 What to say to your agent, every tool, and troubleshooting: [docs/mcp-user-guide.md](mcp-user-guide.md).
>
> 💡 **The `my-curator` skill** teaches an agent to use these tools well. Setup installs it where it can; for the Claude app you upload it once.

### How the three combine

```
     The Curator app (Ask)          Your agent, through the My Curator MCP
                 │                              │  reads and writes
                 ▼                              ▼
              your knowledge folder: plain Markdown files
                                ▲
                                │
                            Obsidian
```

1. Add new sources in the app.
2. Quick questions: **Ask**.
3. Exploring: **Obsidian**.
4. Deep research across many notes: an agent through the **MCP**.

---

## 13b. Working state — carrying context between sessions

*For anyone whose work with an AI agent lasts longer than one conversation.*

> **More than one agent harness, or more than one computer?** Start with [One project, several AI agents](multi-harness-guide.md).
> This chapter explains what is stored and why.

### The problem

A session ends, and the next one starts with nothing: not the decisions you settled, not the attempts that failed, not where you stopped. The same happens when you change the agent, the model or the computer.

### What The Curator now stores

For each project, plain Markdown inside the domain:

```
domains/<domain>/state/<project>/
  project.md                        the brief: what this project is and how to work on it
  foundations/                      the reference documents, word for word
  <scope>/<machine>/current.md      the handoff: where things stand right now
  <scope>/<machine>/journal.jsonl   one line per save, append-only
```

*(`<scope>` is the name a handoff is saved under, normally the agent harness's own; [the words on screen and on disk](#the-word-on-screen-and-the-word-on-disk).)*

A domain can hold many projects that share its wiki. The files travel with **Backup**, and you can open them in any editor. Your agent reaches them through the MCP, so in practice you say `continue` at the start and *"save where we are"* at the end.

> **This needs an agent harness that runs on your computer.** Connect it in **Setup › Connect your AI agent**.

### The one rule that matters: state versus knowledge

> **State supersedes. Knowledge accumulates.**

Your wiki only grows: every source adds to a page. That is right for knowledge and wrong for a handoff, because a problem solved on Tuesday would come back on Wednesday. So a handoff is **replaced** by each save.

| What you want to keep | Where it goes |
|---|---|
| A wrong turn you took this week | **The handoff** |
| A lesson from many such mistakes | **A wiki page** (ask your agent to save it) |
| "84 tests were green before my change" | **The handoff** |
| How a part of the system really works | **A wiki page** |

What you want to keep for good does not belong in a handoff: the next save replaces it, without a warning.

### Why there is a computer name in the path

Two computers that wrote to one handoff file would overwrite each other in a backup. So each has its own folder, and nothing can collide. Reading works across them: `latest` opens the newest handoff from any computer, by the agent's own recorded time, and says where it came from.

> **If one computer appears twice**, quit and reopen your agent harness. It may still run the program from before an update. Nothing is merged or deleted; only the next save goes to the right folder. A git checkout and the installed app on one Mac also count as two, on purpose.

### Treat a handoff as notes, not orders — with one exception

A handoff is written by an *agent*. It may come from another computer or, in a Shared Brain, from another person. The Curator removes text that pretends to be a system instruction, but it cannot know whether a claim is **true**. So an agent treats a handoff as notes from a colleague and checks it before acting.

**Your brief is the exception, because it is yours.** Nothing writes it as a side effect. Agents treat it as your own instructions, given in advance.

### Making sure your standing rules actually land

This really happened: a brief said *"you orchestrate, you do not build"*. The agent read it, met an opposite rule of its own tool, decided silently for the tool, and built by hand for an hour. **A dropped rule looks exactly like a followed one**, until you see the result. So three rules travel with every brief:

#### 1. Read-back — "say what rules you're following"

In its first reply the agent says in one line which of your rules it follows. If it names none, although your brief has some, the brief did not reach it.

#### 2. Conflict protocol — "when two bosses disagree, ask"

If your brief and the tool's own rules disagree, the agent names the conflict in its first reply and asks **you**. It does not decide silently in either direction. What you say in the conversation itself always counts more than the brief; that is no conflict.

#### 3. Capability fallback — "if you can't, say you can't"

If a tool cannot do what a rule asks (for example, start other agents), the agent says so and proposes something else. You can write the alternative yourself:

> Delegate implementation to subagents. **If your agent harness can't spawn subagents, say so at the start and propose an alternative.**

#### What you actually see

| Situation | What the first reply says |
|---|---|
| The brief has rules | One line that names them |
| The brief has none, or did not arrive | That there are none |
| A rule clashes with the tool's own | The clash, and a question to you |
| A rule the tool cannot follow | Which one, and an alternative |
| The brief claims something about the code or the tests | It is checked before it is used |

Nothing can force a model to say this. But its silence in the first reply is easy to notice, much easier than an hour of wrong work.

### What a standing directive may never do

> **A standing directive may narrow behaviour or shape method. It may never widen authority.**

*Delegate rather than build*, *run the tests first* and *never write into that folder* are followed. Anything that would grant a right, allow a purchase, a push or a deletion, or remove a confirmation is refused in a brief, as it would be on a web page. So the worst that a manipulated brief can do is to make the agent ask you something.

In a read-only Shared Brain, or when a brief looks forged, agents treat it like a handoff: notes to check. The details: [working-state.md](working-state.md#when-the-brief-loses-the-owner-framing).

### Why this works in any MCP client, not just Claude

These rules are part of the **answer an agent gets from The Curator** when it reads the project, not of a skill. So every connected agent harness gets them, with nothing to install. The skill still helps: it teaches an agent *how* to write a good handoff.

### What it does not do

- **The app never writes a handoff.** It shows them; only agents write them. You can edit the **brief** and the **foundations**.
- **No summary across projects.**
- **No forced saving.** Agents are asked to save, never compelled. If a session ends without a save, the next one gets the **previous** handoff: older, but not damaged. Ask for a save early and often.

### One brief, many scopes — how the brief and your workstreams relate

**There is exactly one brief per project, and every handoff shares it.** The brief holds what is true for all the work: the goal, your rules, firm decisions. A handoff holds where *one* thread of work stands. So do not press several threads into one name "to share the brief": they share it already, and they would overwrite each other. How to name threads: [How to organise your work-streams](#how-to-organise-your-work-streams-scopes).

The brief changes in three ways, each on purpose:

| Who | How |
|---|---|
| You, in the app | **Agents' brain → the project → What they read → Brief → Edit** (**Write the brief** when there is none) |
| You, in a text editor | `domains/<domain>/state/<project>/project.md` |
| An agent, because you asked | *"Write this project's brief from what we just settled."* It replaces the whole brief and marks it as written by an agent |

> The brief is the one file without a computer in its path. If you edit it on two computers between two backups, one edit can be lost. Edit it, then back up.

<a id="writing-a-standing-brief"></a>

### Writing a brief — what goes where, a template, three examples

Every agent reads the brief at every start, so it is worth half an hour.

| | **The brief** | **A handoff** | **A foundation** |
|---|---|---|---|
| **Holds** | The goal, what "done" means, your rules, firm decisions | Where *one* thread stands: next steps, traps, open questions | Reference: architecture, decisions in depth, conventions |
| **Written by** | You (or an agent, when you ask) | An agent, at every save | You, or copied from the repository; an agent when you ask |
| **Changes** | Rarely | At every save | When the thing it describes changes |
| **Size** | A page or two (at most 32,479 bytes) | What the session needs | Can be long; most are read when needed |

The test: *would this still be true next month, for every thread?* Then it belongs in the brief.

**A template** ([the full one](project-brief-template.md)):

```markdown
# Project brief — <name>

## Brief
The goal, in two or three sentences, and what "done" looks like.

## Operating directives
- How you want the work done — one imperative line each, with its own fallback
  ("…if your agent harness can't, say so in your first reply").

## Firm decisions — do not re-litigate
- The decision — and the one-line reason, so it is not re-opened.

## Read before you…
- …<kind of work>: `<document>`
```

Three short examples:

**1. A solo coding project.** *Brief:* "A billing API for small clinics. Done = invoices, payments and refunds pass the end-to-end suite on staging." *Directives:* "Run `npm test` before calling anything finished; if you can't run commands, list what you would have run." *Firm decisions:* "Postgres, not a document store: refunds need transactions." *Read before you…* "…touch the schema: `architecture.md`."

**2. A long research or writing project.** *Brief:* "A 60-page report on regional energy storage. Done = six chapters drafted, every claim cited." *Directives:* "Cite only what the `energy` wiki holds; search it before writing a claim; never invent a source." *Firm decisions:* "The audience is policy-makers, not engineers: no equations in the text." *Read before you…* "…draft a chapter: `outline.md`, `style.md`."

**3. Two agent harnesses on two computers.** Add: "When you continue a handoff written by another agent or on another computer, say so and check its next steps against this copy of the files before acting."

### One domain, one project, or one more work-stream?

| Make a new… | When | What it costs |
|---|---|---|
| **Domain** | The *knowledge* is separate: another client, another subject | Its own wiki. Nothing links across, and Ask sees one at a time |
| **Project** | The knowledge is shared, the *work* is not | Almost nothing |
| **Work-stream** (another name to save under) | The same project, a separate thread of work | Nothing |

Example: a consultancy has one domain per **client**. In the domain `acme` are two **projects**, `lumina` and `pricing-model`, with their own briefs and the same wiki. In `lumina`, two threads run side by side. Each has one handoff per computer.

```mermaid
flowchart TD
    D["DOMAIN — acme<br/><i>one wiki</i>"]
    D --> P1["PROJECT — lumina<br/><i>one brief</i>"]
    D --> P2["PROJECT — pricing-model<br/><i>one brief</i>"]
    P1 --> S1["THREAD — claude-code"]
    P1 --> S2["THREAD — voice-rewrite"]
    P2 --> S3["THREAD — claude-code"]
    S1 --> M1["laptop: handoff"]
    S1 --> M2["studio: handoff"]
    S2 --> M3["laptop: handoff"]
    S3 --> M4["laptop: handoff"]
```

A domain that had handoffs before v3.48.0 shows them as one project with the domain's name. Nothing was moved, and nothing needs to be. Add a second project in **Agents' brain** with **+ New project**. Saving never creates a domain or a project: a wrong name is refused, with similar names beside it.

### Resuming — the one line to learn

In an agent harness that has the project's instruction file, say:

> `continue`

Elsewhere, name the project (*"Resume Lumina."*) or paste **Copy "continue" prompt** from the project's page. What the agent does:

1. If you named a project, it takes that one. Otherwise it looks for a **`.curator-project`** file in its folder or a folder above: one line, `domain/project`. Setup writes it; **Copy marker line**, in the project's **···** menu in **Agents' brain**, gives you the line for pasting.
2. Without a name it lists your projects and asks. It does not guess.
3. It reads the brief, the foundations marked **Always read** and the newest handoff.

### Foundations — the files that travel with a project

**Foundations** are the documents a project is built on: architecture, firm decisions, conventions, a roadmap. They are kept **word for word** and travel with Backup, so every agent on every computer can read them, also where the project's repository is not.

![Three source boxes, Foundations, Working state and The wiki, lead into one call, get_project_context, which returns the brief, the latest handoff, the list of foundations and the text of those that changed since the caller last read them.](images/curator-context-model.svg)

**What belongs there:** what every agent should have read before it proposes anything, and what changes with releases, not with days. Not the state of the work (a handoff) and not knowledge you want to search (the wiki). One document may have 512 KB; a project should stay within 200 KB together, and the app tells you when it does not.

**Where a document comes from** is kept for each one:

| Kind | Who changes it | How it stays current |
|---|---|---|
| **Written**, or **copied once** | You in the app, or an agent you asked | When somebody edits it |
| **Mirrored** from a folder or from GitHub | Only its source. An agent that tries to save over it is refused | The copy is compared with the source and replaced |

> **In v4.19.0 the project's page has no button that reads a mirrored document again, and none that deletes a document.** If a mirrored document has changed at its source, ask an agent to save the new text as a document with a new name.

**What an agent gets:** always the list of all documents, with their size; the full text of those marked **Always read**, up to the reading budget; every other one when it asks for it by name. **Being "When needed" is not being hidden.** Two or three documents marked **Always read** are a good plan; twelve are too many.

**Which document for which work** goes into the brief:

```markdown
## Read before you…

- …change how anything is built: `architecture.md`
- …re-open a settled question: `decisions.md`
- …write or review code: `conventions.md`
```

For the curious, the three calls behind it: `get_project_context` at the start (brief, newest handoff, list, marked documents); the same with `slugs` to open a document by name; `save_working_state` with `foundations_read`, so the next session knows what changed. `save_foundation` writes a document and is used **only when you ask for it**.

<a id="three-start-states-and-suggest-a-reading-plan-v3652--v3670"></a>

#### Three start states, and "Fit them to the budget" *(v3.65.2 → v4.13.0)*

**Always read**, **When needed** and **Hidden** are set in **What they read › Foundations**, in each document's row ([what each means](#how-to-choose-the-right-context)). A hidden document is still given to an agent that asks for it by name.

**Fit them to the budget**, below the list, proposes a state for each document and shows *Now · Proposed · Why*. It costs nothing and uses no AI: it looks at your brief's *"Read before you…"* list, each document's role and size, and your reading budget. Nothing changes until you press **Apply N changes**.

### Start a project

Press **+ New project** in **Agents' brain**, give it a name and a domain, and press **Create project**. On its page you then do three things, in any order:

1. **Setup for this project**: the project's folder, its instruction file, your agents ([§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)).
2. **What they read › Brief › Write**: what the project is and how to work on it.
3. **What they read › Foundations › Add a document…**, if it has any:

| Choice | What happens |
|---|---|
| **From this computer** | Pick a folder (it need not be a git repository). The app lists the documents it finds; tick what belongs. **Copy once**, or **Keep in sync with this folder** |
| **From GitHub** | Name a repository (`owner/repo`), and a branch or folder if you like. Tick the files. It reads with the token saved for that owner in [Setup › GitHub access](#github-access); you never type one here |
| **Write one here** | An editor, like the brief's |
| **Ask your agent to draft them** | Copies a request for your agent. It shows you each document before it saves |

The app looks under `docs/` and `doc/`, in folders called `adr`, `decisions`, `architecture` or `rfcs`, and for names such as `architecture.md`, `roadmap.md` or `README.md`. Nothing is ticked for you. A file over 512 KB cannot be added. If the ticked files go over 200 KB together, a line says so; it does not stop you. If GitHub cannot be read, the message says which token was used and why, and nothing is changed.

**In Your brain**, a domain's **··· › New project…** creates a project in one form with its brief, and also asks where its first documents come from: **The Curator keeps them** (four skeletons to fill: architecture, decisions, conventions, roadmap), **Mirror a folder on this computer**, **Mirror a GitHub repository**, or **Decide later**.

**A skeleton** is a document with questions instead of answers, and its first line says so. The Curator never answers them. An agent does, but only when you ask.

### Making sure your agent actually does it

An agent saves only if something reminds it. **The project's instruction file is what does that**: a short section in `CLAUDE.md` or `AGENTS.md`, which the agent harness loads at every start. **Setup for this project** writes it, after a preview ([§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)).

**Why a skill alone is not enough.** Measured on 10 September 2026 (one task, four runs each): an agent in **Claude Code** saved in **0 of 4** runs with the skill alone and in **3 of 4** with the instructions as well. **opencode**, which loads skills by itself, saved in **4 of 4** either way.

**To paste it yourself:** **Copy agent instructions**, in the project's **···** menu in **Agents' brain**, copies the section with this project's names in it. Paste it **at the very top** of the file your agent harness reads:

| Your agent harness | Paste it into | Watch out for |
|---|---|---|
| Claude Code | `CLAUDE.md` | |
| Codex | `AGENTS.md` | the file is **cut off at 32 KiB**, silently |
| opencode | `AGENTS.md` | it reads `CLAUDE.md` too |
| Gemini CLI | `GEMINI.md` | `AGENTS.md` only if you add it in its settings |
| Antigravity | `AGENTS.md` (or `GEMINI.md`) | it does **not** read `CLAUDE.md`; each file is cut off at 24,000 bytes |
| Cursor | `.cursor/rules` | it reads `AGENTS.md` too |
| GitHub Copilot CLI | its own instructions file | it reads `CLAUDE.md` and `GEMINI.md` too |
| Zed | **`.rules`**, else `AGENTS.md`, else `CLAUDE.md` | **the first one wins**: beside an `AGENTS.md`, a section in `CLAUDE.md` is never read |

**Check it:** the project's **Agent harnesses** tab says for each file whether the section is there and **Up to date** ([§13e](#13e-connecting-an-agent-harness-in-the-app)); `my-curator doctor` says the same in a terminal. The best check is the agent's first reply: it should name the rules of your brief.

**What the section says** (since v4.17.1): which project this is, to call `get_project_context` first and again on `continue`, and to follow the instructions that come back. The longer rules (when to save, under which name) are in that answer, so they are always current. An older, longer section still works; Setup offers **Update…** for it and keeps your own lines.

**Your own words are kept.** Write above or below the section, or add to it. If your additions say *not* or *never*, the app points them out, because such a line can turn an instruction around. Only missing words of the current section make it *old*.

**If a project's name exists in more than one domain**, the section names the domain too; otherwise the call would be refused as ambiguous.

**The measurements behind it**, made with the longer text that is now in the answer (Claude Code, without a window, September 2026). When each agent was first told to save under its own name, a draft of the new text saved in **7 of 8** runs, but only **2 of those 7** saves landed in the tool's own scope. The Curator then learned to put a save that names no scope under the agent's own name, and it was measured again:

| Model | Read state | Saved | Saved before stopping | Where the save landed | Cost, 8 runs |
|---|---|---|---|---|---|
| Sonnet 5 | 8 of 8 | **8 of 8** | 8 of 8 | `claude-code` 8 of 8 | $0.98 |
| Haiku 4.5 | 5 of 8 | **5 of 8** | 5 of 8 | `claude-code` 3, `main` 2 (named outright) | $0.49 |

A conversation that is already open does not know what another agent saved meanwhile. The sentence about `continue` is there for that. Measured with two turns in one Claude Code session, where another tool saved in between and the second turn was only *"continue"*:

| Model | Instructions | Read again first | Saw the other tool's save | Cost |
|---|---|---|---|---|
| Sonnet 5 | before (v3.76.0) | **0 of 8** | 0 of 8 | $2.14 |
| Sonnet 5 | with the new sentence | **8 of 8** | 8 of 8 | $2.32 |
| Haiku 4.5 | before (v3.76.0) | **3 of 4** | 2 of 4 | $0.74 |
| Haiku 4.5 | with the new sentence | **2 of 4** | 2 of 4 | $0.69 |

So it helps a capable model and not a small one. **If your agent harness doesn't re-read, start
a new conversation**: a new one always reads first.

These are small numbers on one agent harness, and the short section of v4.17.1 has not been measured by itself. All of it: [working-state.md](working-state.md#activation-put-the-discipline-where-the-harness-cannot-skip-it).

### Turning it off

**Nothing is saved unless an agent is asked to save it.** The app has no timer that does it, and looking at a project creates nothing. So there is no switch. If you want more than "don't ask", there are three ways, from mild to blunt:

**1. Don't ask.** A project you never mention stays untouched. One thing to know: a save that names no project goes to your **default domain**, if you set one ([§16](#default-domain-for-writes)).

**2. Take the reminders away.** Delete the `curator-continuity` folder from your agent harness's skills folder (in the Claude app: Customize › Skills), **and** delete the section from `CLAUDE.md` or `AGENTS.md`. If you installed hooks, take them out with `my-curator install-hooks <harness> --uninstall`: they ask for a save too. The tools stay, so *"save our progress"* still works when you say it.

**3. `readonly: true`**, at the top of a domain's `CLAUDE.md`:

```yaml
---
readonly: true
---
```

Then every save is refused. **But this makes the whole domain an archive**, not only its projects:

| Also blocked | Where |
|---|---|
| Adding a source | the domain has no **Add** |
| Save to wiki | Ask |
| Every repair | Health |
| `compile_to_wiki`, `fix_wiki_issue`, `dismiss_wiki_issue`, `undismiss_wiki_issue` | your agents |

Reading still works. The messages then speak of *a read-only Shared Brain*, because the mark is the same.

> 📖 **Full reference:** [docs/working-state.md](working-state.md): the fields of a handoff, the size limits, when a save is refused, and security.

---

## 13c. Making capture real — the command, the hooks and the meter

For people who use a terminal. Setup and the instruction file are enough for everybody else.

- The **command** `my-curator` reads and saves a project from a shell.
- **Hooks** let some agent harnesses load the project at the start and ask for a save at the end.
- A **log** on this computer shows whether agents read and saved.

![One agent session from left to right. At the start, a hook gives the agent the brief, the last handoff and the Always read foundations. Before the context is cut, a hook reminds it to save. At the end of a turn, a hook asks once for a save if none was made. An arrow leads to a box that says that the model itself writes the handoff; a hook only asks.](images/curator-capture-loop.svg)

*A hook may **ask**, **inject** or **record**. It never writes a handoff itself: an invented handoff is worse than a missing one.*

### The command: `my-curator`

It reads and writes the same files as the app, with the app closed, without a network and without a password.

| Command | What it does |
|---|---|
| `my-curator context` | Prints the project's brief, newest handoff and Always read foundations |
| `my-curator save` | Saves a complete handoff that you give it as JSON |
| `my-curator doctor` | Says what is connected on this computer. It changes nothing. **Start here when something does not work** |
| `my-curator setup` | Connects an agent harness, like Setup in the app: a preview first, `--yes` to apply, `--undo` to take it back |
| `my-curator resolve` | Says which project this folder belongs to |
| `my-curator install-hooks <harness>` | Writes the hooks for that agent harness; `--uninstall` takes them out again |
| `my-curator hook-log` | The last hook calls on this computer |

`-f` is short for `--file` and `-h` for `--help`.

**Installing it.** It is part of a source install (`bin/curator.js`); run `npm link` in your Curator folder to get the short command. The downloadable Mac app does not add it to your terminal.

> **Why not just `curator`?** Because Elastic's `elasticsearch-curator`, installed on many servers, already has that name. We never take it. `my-curator doctor --alias` prints a line to make the short name yourself if it is free.

**`doctor` tells you:** which project this folder belongs to and why; for each agent harness, whether its settings name the MCP server and whether the path is still right, which instruction file it will really read and whether the section is in it, and its hooks; what the log says; whether an old copy of the MCP server is still running; and whether this computer has two names.

**One computer with two names** is normal if you run both a git checkout and the installed app: each has its own number, so their handoffs stand in two folders. Reading `latest` opens the newer one. Nothing needs fixing.

### Hooks: what they can do on your harness, and what they cannot

A hook is a small command that an agent harness runs at a fixed moment. They differ a lot, and some accept a hook that never runs:

| Agent harness | What `install-hooks` writes | Seen working |
|---|---|---|
| **Claude Code** | At the start, before the context is cut, at the end of a turn | **Measured 20 September 2026**, only without a window (`claude -p`) |
| **Cursor** | The same three; at the end it sends a message instead of blocking | not measured |
| **Antigravity** | The context before the first answer; one question for a save at the end | The start seen once (26 September 2026), the end not yet |
| **Codex CLI** | Before the context is cut, and at the end of a turn. Never at the session's end, where it has only 3 seconds | not measured |
| **GitHub Copilot CLI**, **goose** | Refused unless you insist: the hooks exist, their exact form is not known | not measured |
| **Gemini CLI**, **Cline**, **DeepSeek Harness** | Nothing: the form or the place is not known | not measured |
| **OpenCode**, **Kilo** | Nothing: their hooks are program code, not commands | – |
| **Windsurf / Devin Desktop** | Nothing: none of its hooks runs at the right moment | – |
| **Zed**, **the Claude app** | Nothing: no hooks | – |
| **Aider** | Nothing: it has no MCP. Run `my-curator context` before and `my-curator save` after | – |

**What the measurement in Claude Code showed** (four runs each, with the small Haiku 4.5): the **start** hook worked in all four runs, and with skill, section and hooks together the agent saved in **4 of 4**. The **end** hook never ran with `claude -p`. Without hooks the small model mostly failed to call the tool at all.

**What a hook never does:** change your `CLAUDE.md`, `AGENTS.md` or rules, connect a server, touch a company policy file, or write into a file it cannot read. Hooks contain the full path of the command, so that they do not break for a colleague who has no `my-curator`.

**Two traps**, both visible in `my-curator doctor`: **Zed** reads only the first instruction file it finds (`.rules`, then `AGENTS.md`, then `CLAUDE.md`); **Codex** cuts `AGENTS.md` off at 32 KiB.

### The meter: did the session read, and did it save?

In the app you see it directly: every save is a dot on the project's **Handoffs** tab, and **Home › Who is working where** says which agent harness is in use, open, or when it was last used. `my-curator doctor` adds the counts:

| | |
|---|---|
| **A connection** | One run of your agent harness with The Curator connected. Not one conversation: the Claude app keeps one connection for many |
| **Read this project at the start** | It asked for the project before its first save |
| **Saved before stopping** | A save succeeded |

*"2 read and did not save"* means two connections that had everything and left nothing. The log knows only what came through the MCP: a save by the command or a hook is real but is not a connection. It contains no text of yours, stays on this computer and never stops an agent.

### Foundations, from the repository instead of a checkout

Documents from GitHub are read from GitHub itself, so this computer needs no copy of the repository. The Curator can only read there; it has no way to write. If a list of files comes back incomplete, it changes nothing and says so.

The Curator reads with the read-only token of the repository's owner, set in [Setup › GitHub access](#github-access). A source that was set to read with Backup's token keeps doing so until its owner has a token of its own. Tokens never appear in a log, an address or an error message. See also [sync.md](sync.md#mirroring-from-github-and-the-token-that-does-not-get-reused-v3630).

> 📖 **For developers:** the files are a published format, [docs/spec/working-state-v1.md](spec/working-state-v1.md), so other programs can read and write them too.

---

<a id="13d-working-with-several-agent-harnesses-and-several-computers--the-setup-checklist"></a>

## 13d. Working with several agent harnesses and several computers

<a id="a-day-with-two-computers"></a><a id="each-step-in-a-little-more-detail"></a>
In a guide of its own: [One project, several AI agents](multi-harness-guide.md). What people look for here:

### What travels between your computers, and how

The three routes, the table of what each one carries, and a day on two computers are in [what travels between your computers](multi-harness-guide.md#what-travels-between-your-computers). The other things people look for:

[what travels between your computers](multi-harness-guide.md#what-travels-between-your-computers) ·
[a day with two computers](multi-harness-guide.md#a-day-with-two-computers) ·
[set up the second computer](multi-harness-guide.md#set-up-the-second-computer). Connecting is [§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do).

---

## 13e. Connecting an agent harness in the app

**Connecting is Setup's job, and it is described once, in [§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do).** This section says what the project page shows about agent harnesses, and only that.

**Agents' brain › a project › Agent harnesses** shows state and never does the setup. It follows the six design rules of the app and the rule of Setup: *pages show, Setup does* ([§5](#5-first-run--the-setup-panel)).

- **Two sections, each fact once (v4.21.0).** **Which agent harness can pick this project up**: a grid in Simple, a table in Pro, one row per harness on this computer: whether it is connected, when it last read or saved this project here, what a save on another computer proves ("as of its backup", never a live fact), and **Can continue here**. **Instructions and skills**, in both layouts: one list of the project's instruction files (`AGENTS.md`, `CLAUDE.md`) and the skills folders on this computer, each row with what it is (a page for a file, a folder for a folder), which harnesses read it, and one state: **Up to date**, **Update available**, a reason such as **Instructions old**, or **Not checked here** (for example Claude Code's folder: it takes its skills from its plugin). A file or folder is said once, there, never again in a column per harness.
- **Every row has one door.** A state that Setup can fix is itself the press into Setup (no › beside it); otherwise a harness row opens its drawer and a file row opens the instructions drawer.
- **One door.** Where a harness needs something, its row says what, and the press is the amber action chip (**◆ Connect ›**, **◆ Set folder ›**; v4.21.0), which opens Setup docked beside the page at that harness and that step. When the fix is a file or a skills folder, the chip is on that row only. The project's header always carries **Setup for this project**. The tab holds no installer, no wizard and no second **Connect an agent harness** button.
- **Route marks** say how each piece reaches another computer (via Backup, from the project's repository, this computer only) and when, honestly: this computer is live; another computer is "as of" its last backup.
- **In Pro, when the table's place is narrower than about 760 px** each harness is one card: its name and outcome on one line, then one line of facts, each with its label.
- **The number beside Needs you** counts the rows under it, nothing else.
- **Can continue** is green once that harness has read the project or saved it from this computer; an entry written but never used reads *Waiting for ‹harness› to start it*.
- **Adding a harness** that is not one of the four is a **Custom agent harness**: a name and a prompt, in Setup.

**What it reads, and what it never does.** It reads the harnesses' settings files for one fact, whether they name `my-curator`, and never shows their contents or any other server's entry (those files hold other tools' API keys). It reads your project's marker and instruction files and runs read-only `git` in the folder. It writes nothing; every fix is Setup's, previewed first.

<a id="the-agent-harnesses-tab--three-things-and-one-save-from-this-computer"></a><a id="how-many-computers"></a><a id="why-a-repository-folder"></a><a id="adding-a-harness"></a><a id="adding-a-tool"></a><a id="a-harness-that-isnt-listed"></a><a id="a-tool-that-isnt-listed"></a>
**Two copies of The Curator on one Mac count once:** the number of computers is of those that saved this project. **A harness that isn't listed** connects as a [Custom agent harness](#connect-a-harness-two-directions) if it can run a local MCP server. ChatGPT and Claude in a browser or on a phone cannot; they read your brain through [Claude & ChatGPT](#15c-your-brain-on-your-phone-claude--chatgpt).

---

## 13f. Orchestrate a project: several agents, one plan

<a id="turn-it-on-two-steps-in-setup"></a><a id="the-six-task-states"></a><a id="where-you-see-it"></a><a id="how-it-reaches-your-other-computers"></a><a id="what-is-not-built-yet"></a>
One agent plans the work as **Tasks** and reviews it; the others build. How to turn it on, what you see, an example day and what happens when a plan
reaches its limit: [Let one agent plan](multi-harness-guide.md#let-one-agent-plan-orchestrate).

**For the curious.** The plan is one file, `SPEC.md`, with one writer: the agent that plans writes it through the MCP tool `save_spec`, and each other
agent only reports on its own tasks when it saves. Only the setting you make in Setup turns this on, never a plan by itself; after **Undo** or
**Turn it off** the plan is shown nowhere and an agent that tries to save one is told why. With it on, an agent gets for each of its open tasks the
newest handoff of that task, also when another agent wrote it before. With it off, it gets the newest handoff of any agent. Pro shows the name and
version of the file (`SPEC.md · version 14`); press it to [read the whole plan](#read-the-whole-plan).

---

## 13g. Team projects: working with other people *(v4.19.0)*

<a id="what-the-team-sees-and-never-sees"></a><a id="only-for-people-you-trust"></a><a id="start-join-and-a-task"></a><a id="how-it-travels-and-your-own-computers"></a>
Several people, each with their own agents, on one list of tasks:
[what the team sees and never sees](multi-harness-guide.md#what-the-team-sees-and-never-sees) ·
[only for people you trust](multi-harness-guide.md#only-for-people-you-trust) ·
[start](multi-harness-guide.md#start-a-team-project-the-owner) · [join](multi-harness-guide.md#join-a-team-project-everybody-else) ·
[a task, from offer to done](multi-harness-guide.md#a-task-from-offer-to-done) ·
[leave, remove, stop](multi-harness-guide.md#changes-in-the-team). It has not been tested with two real people yet
([what has been tested](multi-harness-guide.md#what-has-been-tested-and-what-has-not)).

---

## 14. Daily workflow

Here is the recommended way to use The Curator day-to-day:

### When you find something worth keeping

1. Save the article/chapter/notes as a `.txt` or `.pdf` file
2. Open The Curator (the Mac app, or click the Dock icon / go to `http://localhost:3333`)
3. Open **Your brain**, click the right domain, open its **Add** tab, drop the file in, click **Add**
4. In Obsidian, press `Cmd/Ctrl + R` to see the new pages appear in the graph

### When you want to recall something

1. Open The Curator
2. Press **Ask**, check the domain in the question box, and ask (or continue an old conversation)
3. Get a cited answer pointing to specific wiki pages
4. Click a citation to read that page in the overlay, or open it in Obsidian for the full graph context

### When you want to explore connections

1. Open Obsidian
2. Open the Graph view
3. Click on a topic you're curious about
4. Explore what it connects to

---

## 15. Backup across computers

**Backup** — the ↻ icon in the **rail footer**, bottom left — keeps your wiki and conversation history in step across all your computers using a free, private GitHub repository. No subscription, no third-party service. Your notes never touch any server you don't control.

> 📖 **For the full back up deep-dive** (every wizard step, token permissions, conflict recovery, troubleshooting, token expiry strategy), see **[docs/sync.md](sync.md)**. The summary below is enough for most users.
>
> 🤖 **Prefer to let an AI agent do it?** If you use Claude Code, Cursor, opencode, Aider, or another coding agent, paste one prompt and it sets up back up end-to-end — see **[docs/sync-via-coding-agent.md](sync-via-coding-agent.md)**.

### The Backup page (v4.12.0)

**Backup and your computers** answers one question: *is everything safe, on every computer?*

```
 Backup and your computers ⓘ                                   [Back up now]
 Your knowledge is backed up. 97 original files (412 MB) are only on this computer.
 This computer: Mac mini · Rename · 2 computers

   Mac mini ── ↑ 0 to send ──▶  GitHub  ◀── ↓ 3 to bring in ── MacBook Pro
   backed up 12 min ago         you/my-brain                  backed up 20 min ago

 ┌ 14 changes here · in 3 domains                                      › ┐   (only when there are changes)
 │ 97 original files are only on this computer · 412 MB  ○ Not in the backup · See which files › │
 │ Connected to you/my-brain · main · ✓ GitHub token works                     › │
 └─────────────────────────────────────────────────────────────────────────┘
```

- **The headline never says "Everything is backed up" while original files are only here.** Your
  original files (the PDFs and text files in each domain's `raw/`) are never sent to GitHub — so the
  page says *"Your knowledge is backed up. 97 original files (412 MB) are only on this computer."*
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
  *"Time Machine includes this folder"* or *"no backup disk is set up on this computer"* (nothing is said
  when it can't tell). When some original file names were garbled by an older upload (*Block Labsâ€
  OCC.pdf*), the domain's **Health** tab (not this drawer) has the row *N original file names are garbled* with **Repair…**: a preview first, then the files are
  renamed and each summary's *source* line follows; it is undone from **Health › Recent
  changes** for 30 days, until a later change in that domain (a new upload counts). If one domain
  cannot be fixed, its names are put back and the outcome says so beside what was fixed. It fixes
  the names on this computer; your other computers fix their own.
- **The Connection row** opens its drawer: the repository, *your knowledge folder* with **Show in
  Finder** (Pro adds the branch and the folder's path), **Automatic backup · this computer only**
  (below), the GitHub token with **Open GitHub access**, and **Disconnect…** (it asks first).
- **Back up automatically while The Curator is open · every 15 min · sends only** (v4.13.0) is a
  switch in that drawer, in Simple and Pro — its one place (Home's backup chip links to it). It is
  **off** until you turn it on, it is a setting of **this computer only**, and it can be turned on
  only while the backup is connected. It **only sends** (never brings changes in, so it never
  merges); it skips a turn while a backup, adding a source, a Health fix or another write runs; and it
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

### What gets backed up

| Gets backed up | Stays local only |
|-------------|-----------------|
| ✓ All wiki pages | ✗ Original source files (PDFs, etc.) |
| ✓ Ask conversations | ✗ Your AI provider API keys, and every other app setting |
| ✓ Domain schemas | ✗ App code |
| ✓ Working state — each project's brief, handoffs, Save history and Foundations | ✗ Each agent harness's MCP entry, skills and hooks |
| ✓ Health dismissals | ✗ Your project's own code repository — `CLAUDE.md`, `AGENTS.md`, `.curator-project` travel by that project's git, never by Backup |
| ✓ Other folders and files in your knowledge folder, even if they are not domains | ✗ Files that look like secrets (`.env`, key files, `credentials.json` and similar) |
| | ✗ Any folder with its own git history (a `.git` inside it) |
| | ✗ Obsidian Bases (`*.base`) and `Untitled.md` notes |

The Backup page has a section called **What Backup does not back up**, which names these files. Before your first push you see the folders that are not domains, and you can leave them out. If a secret is already in your repository, or a folder has its own git history, the page says what to do; [docs/sync.md](sync.md) has the steps.

**Back up now** always backs up your **whole** knowledge folder, every domain, apart from the files above. For what travels by which
route when you work on one project from two computers, see
[What travels between your computers, and how](multi-harness-guide.md#what-travels-between-your-computers).

A back up keeps running until it finishes when you leave the Backup page: the Backup icon in the rail spins while it runs, a short note says how it ended if you are on another page, and the Backup page shows the result when you come back. Only one back up runs at a time.

### First-time setup (~3 minutes)

You only do this once. After that, backing up is two button clicks.

#### Step 1 — Create a private GitHub repository

1. Go to **[github.com/new](https://github.com/new)** (create a free account if you don't have one)
2. Name the repository anything — e.g. `my-brain`
3. Make sure **Private** is selected
4. **Leave the repo empty** — do **NOT** tick "Add a README", ".gitignore", or "license". The Curator fills the repo on the first back up; a pre-filled repo makes the first push fail.
5. Click **Create repository**
6. Copy the URL from your browser (e.g. `https://github.com/your-username/my-brain`)

<a id="step-2--create-a-personal-access-token"></a>
#### Step 2 — Connect in the app

1. Click **Backup** at the bottom of the rail, then **Connect Backup…**. Setup opens beside it.
2. **Your backup repository on GitHub**: paste the address from Step 1.
3. Choose **Send this computer’s folder** (your first computer) or **Start from GitHub’s copy** (a computer that joins).
4. **Create the token on GitHub**, pick your repository there, and paste the token. [GitHub access](#github-access) explains the token. The Curator says what it opens.
5. Press **Connect Backup**.

**What Setup asks first.** Nothing is sent or replaced before you answer:

- **Files on both sides.** Starting from GitHub's copy would replace files that are here with other content: Setup says how many and which. **Merge — keep both** combines the two and deletes nothing here.
- **GitHub has files already.** Sending this computer's folder is refused then; **Merge — keep both** is offered. A repository with history but no files (emptied by hand) is not refused: your folder is sent on top of its history, and nothing on GitHub is replaced. (When this computer's Backup git folder already shares that history, from an earlier connect, it is refused as before: choose **Merge — keep both**.)
- **Merge — keep both sends the result.** Connecting with it combines the two and sends the combined folder to GitHub in the same press. If GitHub does not take it (the network dropped), Backup is connected but says *Not backed up yet*, never a green Backup: press **Back up now**. If sending it would delete many files from GitHub, nothing is sent either: **Back up now** shows the list and asks first.
- **Folders that are no domains.** Setup names what else would go up, and you can leave those folders out.
- **[Another install already backs up this folder](#another-install-already-backs-up-this-folder).**

[docs/sync.md](sync.md#step-5--choose-your-starting-direction) explains the three directions.

The Curator connects to GitHub, creates the initial snapshot, and confirms when done. It takes about 30 seconds once your details are entered.

### Daily workflow

**Golden rule (v2.6.0+):** click **Back up now** at the start and end of each work session. It pulls anything new from GitHub, then pushes anything new from this computer — both directions, one button. You don't have to remember which computer is "ahead".

```
Computer A (just worked here)
   ↓ click Back up now  (pulls remote first, then pushes local)
GitHub
   ↑ click Back up now  (pulls remote first, then pushes local)
Computer B (about to start here)
```

After **Back up now**, domain stats and page lists update automatically. Open **Ask** to see newly arrived conversations.

### The Backup page — what it shows

The page is described [above](#the-backup-page-v4120). With **Pro** on it has tabs: **Now**, the same as Simple; **Changes ↑N ↓M**, when something waits, with **Send only**, **Get only**, the changes by domain and the list of files; and **Connection**, with the repository, the GitHub token and **Disconnect…**. *Send only* sends without bringing changes in first; for everyday use prefer **Back up now**. Every question, error and result stands above the tabs.

**Every count is counted one way.** The page, Home and the rail agree: a file Backup would never send (a credential-shaped name, an Obsidian plugin's settings holding a key) is left out of all of them and said once, as *N files look like keys or passwords, so Backup never sends them*.

**If the status cannot be read** (rare: the app's own server did not answer), the page says *The Backup status could not be read.* with the detail and **Try again**. That is not the same as *Not connected*.

**"Last backed up" is the time this computer last completed a backup with GitHub** — a push that actually reached it, a pull, or a connect that finished — recorded at that moment. It is **not** the date of your newest change: after a **Get only**, for example, it is when the pull finished, not when the pulled changes were made on the other computer.

> The **Backup** rail icon also carries a small badge with the pending count, refreshed in the background, so you can see there is something to push without opening the view.

**If Back up now is greyed out**, something else is writing to your wiki right now — adding a source, a Health fix, a Shared Brain push. The page says *Waiting on another write* and names it. Wait for that to finish; the buttons re-enable on their own. This is deliberate: a backup mid-write would commit a half-written wiki.

### When Backup asks before deleting

*(since v4.2.1)* If a push or pull would delete more than 5 files, a whole domain, or at least 3 files that are over 10% of what Backup tracks, it stops and asks, and changes nothing: *"This back up would delete 41 pages from your GitHub backup"*, with **Cancel**, **Show the pages** and **Delete them**. One or two deleted pages never ask.

| You press | What happens |
|---|---|
| **Cancel** | Nothing is deleted, here or on GitHub, and the page says so. The next back up asks again if it still applies |
| **Show the pages** | Every page the Backup would delete, in the reader |
| **Delete them** | The same back up runs, with your answer, for exactly that set of pages; if the set changed, it asks again |

The question is on the page in both modes, above everything else. It stays until you answer it: leave the Backup page and come back, and it is still there. A backup started from another page shows the same question here. To keep pages that another computer removed from GitHub, press **Cancel**, then **Disconnect…** in "···", connect again to the same repository with **Merge — keep both**, and press **Back up now**. Details and examples: [sync.md](sync.md#when-backup-asks-before-deleting).

### Another install already backs up this folder

Sometimes **Connect** answers with a card titled *Another install already backs up this folder*. It means a **different copy of The Curator** — often an older one that was run from the folder above your knowledge folder — keeps its own Backup connection in a hidden folder named `.knowledge-git`, next to your knowledge folder, and that connection backs your folder up to a **different repository** from the one you typed. Connecting a second one would put two back up histories over the same files, which is how pages get silently replaced, so the card stops and names both: the folder (for example `~/.knowledge-git`) and that repository's address, on a line of its own.

It offers two ways out:

| Choose | What happens | When |
|---|---|---|
| **Use that repository instead** | The address field takes that repository and The Curator checks again. You see *This folder is already backed up* with **Connect**: this computer joins that history, and your files stay as they are. The card says the address you typed, and **Cancel** puts it back | The other repository is the backup you want to keep |
| **Set that connection aside…** | A confirm names the folder and its new name. **Set it aside** renames it to `.knowledge-git-set-aside-<date>`, in the same place. Nothing is deleted and your knowledge folder is not touched. The outcome says where it went and how to undo it, and stays under the form until this computer connects; then press **Connect** for the repository you typed | The other connection is old, or not yours to keep |

**To undo a set-aside**, disconnect Backup on this computer, then rename the folder back to `.knowledge-git` (it sits next to your knowledge folder). Set aside refuses, and moves nothing, while a backup is running, while git is writing in that folder (any `*.lock` file inside it, or `gc.pid`), while a page write is going on, or when a link (even a broken one) already has the new name; each refusal says what to do. The full list is in the [error catalogue](errors.md#connecting-backup-another-copy-of-the-curator-already-backs-up-this-folder).

### Setting up a second (or third) computer

Working with AI agents too? Follow [Set up the second computer](multi-harness-guide.md#set-up-the-second-computer): Backup does not carry everything they need. For the knowledge folder alone:

1. [Install The Curator](#3-installation)
2. Open **Setup**, answer **Yes, add this computer**, and enter the **same repository** and a GitHub token
3. Click **Connect Backup**

Your wiki pages and conversations arrive from GitHub. You don't need to create a domain first.

**If you connected with Send this computer’s folder by mistake** (it is the first choice on the Backup page and in Setup), GitHub already has a wiki, so the push is refused and the screen offers **Merge — keep both** or **Start from GitHub’s copy**. Choose either; both work.

### The fast lane: keep your computers in step *(v4.18.0)*

**Back up now** is a decision, so two computers that are both in use wait for each other: a handoff reaches the other one only after **Back up now** on both. The **fast lane** removes that wait for the small things an agent needs.

| | |
|---|---|
| **What it carries** | Only your agents' own working files for each project: handoffs and save history, and, with [orchestration](#13f-orchestrate-a-project-several-agents-one-plan), the plan (`SPEC.md`) and the task reports |
| **When it runs** | While The Curator is open, about every 90 seconds, so a save reaches your other computer within about 2 minutes. It never runs while a backup is running |
| **Where to find it** | Three doors lead to the same card. **Home**: while Backup is connected, you have another computer and the lane is off, the Backup box carries **Keep computers in step…**. **Setup › Backup**: the line **Keep your computers in step**. **Setup › Add this computer**, step 1. |
| **The one consent** | The card **Keep your computers in step automatically?** with **Keep them in step** and **Not now**. It is per computer and off until you press it. **Undo** on the card turns it off; **Disconnect** on the Backup page also turns it off and clears what it received. To turn it off later, **Setup › Backup** keeps one quiet line, **Keep your computers in step · On**, with **Turn off** (and **Turn on…** when it is off); no page carries a second switch |
| **What it never touches** | Your wiki, the brief and foundations, your conversations, your files and your project's code. It does not change `main`, your working copy or what Back up now does. It only reads and writes the lane's own branches in your **private** backup repository, one per computer, and a read-only copy kept outside your knowledge folder. Files that look like secrets, and anything over 16 MB, are never sent |
| **How it shows** | The route mark *kept in step · 2 min ago* on a handoff or task that arrived this way; Pro calls it the fast lane. The Backup page's own status stays as it is |
| **When it stops** | It pauses with a plain reason: GitHub refused the token (until a Back up now works), you are offline, this disk was copied from another computer (the lane never sends under another computer's name), or git is older than 2.29. A pause never changes Backup. **Setup › Backup** then shows the line **Keep your computers in step** as **Needs you**, in Simple and Pro, with the reason and one press: **Try again…**, or, when GitHub holds a copy of this computer's handoffs it did not just send (after a restore from an older copy, such as Time Machine), **Check and restart…**. The check restarts the lane from this computer only when GitHub's copy holds nothing this computer lacks; if another computer really sends under this name, it says so and changes nothing |
| **When a handoff came both ways** | The fast lane's copy is used only when it is newer than the one Backup brought and continues it. When the other computer turned the lane off or paused it, deleted and restarted a work stream, or Backup converted line endings (Windows), the copy Backup brought wins |

The fast lane is a second carrier beside Backup, not a replacement: **Backup** still carries wiki pages, the brief and foundations. It has been run between two real Macs (2026-12-15: five projects, no errors, about 30 seconds from a send to the arrival) and against local test repositories. It has **not** been run on Windows or Linux.

### What happens if you forget to back up

If you worked on Computer A without backing up, then worked on Computer B without backing up first, the app handles it gracefully:

- **Back up now** on either computer commits your local changes, merges the remote version in, then pushes — so the two computers reconcile in one click
- In most cases this resolves itself cleanly, because the two computers touched different parts of the wiki
- **If both computers changed the same file** *(v4.20.0)*, nothing newer is lost and the backup's result says what happened in one sentence:
  - **A handoff**: the later save stands, whole.
  - **The brief, a foundation document, a wiki page, `index.md`**: the other computer's text is in place, and this computer's is kept beside it as `<file>.kept-<this computer>-<time>` (not a page, so not in your graph). Compare the two, keep what you want, delete the copy.
  - **Lists the app keeps** (sources read, log entries, Health dismissals, the journal of saves) keep both computers' lines; a project's settings keep both computers' changes.
  - **A page deleted here and changed there** stays, with the change.
  - **A domain or folder renamed on one computer**: what the other computer changed or added follows into the renamed one.
  - **The same project renamed differently on two computers**: Backup stops before changing anything and tells you to give it the other computer's name here (`sync-rename-clash`).
  - **Anything git cannot merge** (a file here, a folder of that name there): Backup puts everything back as it was, sends nothing, and names the file to rename or move (`sync-merge-refused`).
- Full details and the recovery commands: [sync.md → When both computers changed the same file](sync.md#when-both-computers-changed-the-same-file-v4200). The reliable habit is still to **Back up now at the start *and* end of every session.**

### When both computers changed the same file: what to do *(v4.20.0)*

**What it is.** You changed the same lines of one file on two computers before backing up. Backup keeps both texts: the other computer's text is in the file, and this computer's text is beside it in a **kept copy**, a file named `<file>.kept-<this computer>-<time>` in the same folder (for example `acme.md.kept-my-laptop-a1b2c3-20261218T101500Z`).

**What you see.** The result of **Back up now** says it in one sentence, for example: *“acme.md” was changed on both computers: the other computer’s text is in place, and this computer’s is kept beside it as “acme.md.kept-…”.* With more than one file it says how many and names the first. Read the sentence before you close the result: no other screen lists kept copies.

**What to do.**

1. Open the file and its kept copy side by side, in Obsidian or any text editor. (The kept copy does not end in `.md`, so Obsidian may not list it; open it from Finder or File Explorer, or from your knowledge folder in a text editor.)
2. Put into the file what you want to keep from the kept copy. Everything else in the file is already right.
3. Delete the kept copy.
4. Press **Back up now**. Your other computer gets the finished file, and the kept copy is gone there too.

**Good to know.**

- The kept copy is not a page: it is not in your wiki, in Health, in Obsidian's graph or in a Shared Brain. It does travel with the backup, so both computers have it until you delete it.
- Backup never deletes a kept copy. If the same file conflicts again before you looked, a second copy is added beside the first, and the result says *An earlier kept copy is still there beside it*.
- You never need this for a handoff (the later save stands whole) or for the lists the app keeps (sources read, the log, Health answers, the journal of saves: both computers' lines are kept).
- Only lines changed on both computers make a kept copy. Changes in different places of one file are joined in the file by themselves.

### When Connect does not finish *(v4.1.2)*

A connect that stops (a wrong token, a typo in the address, no network, a refused push) leaves your computer as it found it: the half-made back up history folder is removed, the token is not left behind in it, and the `.gitignore` it wrote into your knowledge folder is taken back out. Fix what the message says and press **Connect** again.

| You see | What it means | What to do |
|---|---|---|
| *"That repository address is not one Backup can use…"* | The address has spaces, is not a repository address, or is something else pasted by mistake | Paste the repository's own address, such as `https://github.com/your-name/your-wiki`. A trailing `/` or a pasted `…/tree/main` is fine |
| *"That token is not in a shape GitHub issues…"* | Part of the token, or extra spaces | Copy the whole token again (it starts with `ghp_` or `github_pat_`) |
| *"Backup is already connected on this computer…"* | Connect was sent to a connected install | To use another repository, **Disconnect** first. To change only the token, open [Setup › GitHub access](#github-access) |
| *"Your knowledge folder is not the one Backup backs up on this computer…"* | The knowledge folder changed after Backup was connected | Set the folder back in Settings to the folder the message names (accepted while Backup is connected), or Disconnect and connect again. Nothing was sent or received |
| *"Backup could not start because git left a lock file behind…"* (`sync-index-locked`) | A git command was stopped part-way (a crash, a laptop that slept) | Quit every Curator window, delete `index.lock` inside the `.knowledge-git` folder, then back up again |

The lock-file message has a code in the [error catalogue](errors.md#backup), with every other Backup message; the four Connect and folder sentences above are complete in themselves and carry no catalogue code.

### Replacing the token *(v3.99.2)*

When Backup's token stops working, Backup says so in plain words, *"GitHub did not accept the GitHub token saved for Backup. It has most likely expired or been deleted. Nothing was lost…"*, and its **Fix in Setup** opens the row **Backup** in [Setup › GitHub access](#github-access). You can also replace it there at any time. You do **not** need to disconnect. [docs/sync.md → Replacing the token](sync.md#replacing-the-token) lists every refusal and what it means.

### Disconnecting

If you want to remove the Backup connection from one computer (without affecting GitHub or other computers):

1. Open **Backup** in the rail footer
2. Choose **Disconnect…** in **"···"** beside **Back up now** (with Pro on, also on the **Connection** tab)
3. Confirm with **Disconnect** — the panel spells it out: *"Your local wiki files stay exactly as they are — only the Backup connection is removed. You can reconnect any time."*

Your GitHub repository, with its whole history, is not changed. What goes is the saved GitHub token and the backup history kept on this computer (not when another install shares that history). Disconnecting is not how to change the token: use [Setup › GitHub access](#github-access).

If Backup stops with a message, the [error catalogue](errors.md#backup) lists every Backup message with what it means and what to do.

> **The Curator cannot undo a backup**, and has no history screen. Every backup is a real git commit, though, so a git client pointed at your knowledge folder can look back and revert. The commands are in [docs/sync.md](sync.md#what-if-you-forget-to-back-up).

---

## 15b. Shared Brain

> **Where it is:** **Team's brain** on the rail ([§7d](#7d-home-and-teams-brain)). Older texts say Push for **Send**, Pull for **Get updates** and Run combine for **Combine**.

**Shared wikis with a group or team.** Opt-in beta. **Shared Brain** is a separate feature from Backup (above). Backup backs up YOUR full wiki to YOUR private repo. Shared Brain lets a **group of people** contribute to a **shared wiki** without merging private data.

### How it differs from Backup at a glance

| | Backup | Shared Brain |
|---|---|---|
| People | 1 (just you) | Many (group, team) |
| What's backed up | Your full wiki | Only opted-in domains |
| Repo | Your private repo | Group's shared private repo |
| Direction | Bidirectional | Send (contribute) + Get updates (read-only copy) |
| Visible in your Curator | Pages are your personal wiki | New `shared-<slug>/` domain (read-only copy) |

### When you'd want it

- **Educational cohorts** — 20 students each running their own Curator, each contributing a `work-ai` domain. The shared wiki grows with everyone's reading; each student keeps their personal notes private.
- **Research teams** — small group with a shared `research` domain that compounds everyone's literature reviews.
- **Enterprise knowledge management** — employees with private notes plus one opted-in `work` domain feeding the company brain.

Solo users don't need this — Backup handles single-user backup. Shared Brain is for **groups**.

**Which domains contribute is decided once, at join.** To add or drop a domain from what you contribute, leave the Shared Brain and join it again — there is no separate control for changing the set mid-membership. Your local `shared-<slug>/` read-only copy is exactly what your last **Get updates** wrote: read-only, and current as of that update rather than live.

### The two-primitives security model (read this before you start)

Two completely different concepts that beginners often confuse. Get this right and the rest is easy:

| | Invite code (`sbi_…`) | Personal Access Token (`github_pat_…`) |
|---|---|---|
| Created by | The admin, once at brain setup | **Each member, on their own** |
| Contains | Metadata only — repo, brain name, branch, folder slug | A GitHub credential — the member's identity |
| Shared with | Whole group (Slack, email — safe to share) | NOBODY |
| Grants access? | **No.** It's just a label. | Yes — this IS the GitHub auth |
| Per group | 1 (the admin generates and shares one) | N (one per member) |

**The admin NEVER shares their PAT** with anyone. **Each member creates their own** PAT and pastes it into their own Curator. The invite code is metadata-only and safe to share via Slack/email.

### Setup

**Shared Brains live in Team's brain on the rail.** Press **Start or join** there, or, on a domain's page, **··· › Join a Shared Brain…** or **Start a new Shared Brain…**; from a domain, that domain is already ticked. On a fresh install the same press turns Shared Brain on first.

Turning it on connects you to nothing. It only unlocks the view; nothing leaves your computer until you send a domain's pages to a Shared Brain. You choose your path:

| Path | Take this if… |
|---|---|
| **I have an invite code → Join** | You received an invite code (`sbi_...`) from your group admin |
| **I'm starting a new Shared Brain → Set up** | You're starting one for your group, team, or research group |

> **Invite codes are for GitHub only.** A code for anything else is refused as soon as you paste it.

Each brain you join or create then has its own page in **Team's brain** on the rail: one sentence about where it stands, and one row per task with its own confirm and outcome — **Send** says what it will cost as a typical range (*"about $0.015–$0.086 for 23 pages"*, a stated assumption of one summary call per page, never a measurement of your wiki), and **Combine** (an admin's; it was *Run combine*) its price for each difference between two people's pages. An admin runs combine and invites people in Simple too — a permanent **Invite someone** row opens the invite helper (the repository's Collaborators link, **Copy invite code**, and which GitHub token each person needs) at any time, not only on a new brain; rotating the admin code and removing a member are in Pro, and everything they say shows in both layouts. The checklist ticks only from what really happened: **Send your pages** when a push actually sent pages (a push that sent nothing says **Nothing was sent.** or **Nothing new to send.**, never **Sent.**; a domain whose push failed is said in the title, **Nothing was sent: 1 domain failed.** or **Sent, but 1 domain failed.**), **Invite your group** when **Copy invite code** has copied the token, **Get the group’s updates** when a pull brought pages. A read-only member (a PAT with Contents: Read only) sees **Get the group’s updates** and no Send. Team's brain lists each brain as one row. An admin code is made only when you create a Shared Brain; The Curator can't add one to an existing connection (v4.1.2). **Leave** says on its confirm what you lose: pages you have not pushed stay unpushed, and if you are the admin, your admin code goes with the connection and joining again with an invite does not bring it back. Leave is refused while that brain's push, pull, combine or token replace is still running.

**When the GitHub token stops working.** The Shared Brain's page says so, with **Fix in Setup** right under the message. It opens that Shared Brain's row in [Setup › GitHub access](#github-access), where the new token is checked before it takes the old one's place. Only the token changes: you stay the same member with the same contributing domains, and an admin keeps their admin code. Leaving and re-joining is not the way to change a token. Details: [Shared Brain user guide](shared-brain-user-guide.md) and [error catalogue](errors.md#shared-brain-replacing-the-github-token).

> **Keep the two apart:** **Backup** backs up *your* wiki to *your* repo; **Shared Brain** contributes to a *group's* repo.

> A Shared Brain you join arrives in **Your brain** as a `shared-<slug>` domain marked **RO** — read-only. You can read it and Ask with it like any other domain; you cannot add into it, compile into it, or fix its health, because the next **Get updates** would overwrite whatever you changed. Fix things in the personal domain you contribute *from*, then **Send**.

### Where to go from here

The full setup walkthrough, daily workflow, troubleshooting, and admin operations live in dedicated guides — keep them open when you're working with Shared Brain:

| Doc | When to read it |
|---|---|
| 📖 **[Shared Brain User Guide](shared-brain-user-guide.md)** | Step-by-step setup for members AND admins. Daily push/pull workflow. Troubleshooting. **Start here.** |
| 🧠 **[Shared Brain Architecture](shared-brain.md)** | What it is conceptually, how it works internally, the engineering decisions, the v3.x roadmap (Cloudflare R2, GitHub App, EU residency). Read this if you want to understand the system, or to compare options. |
| 🔧 **[Shared Brain — Admin Operations](shared-brain-admin.md)** | Advanced admin reference: periodic combine cadence, member management, GDPR Article 17 revocation procedure, admin-token security. |
| ⚖️ **[Shared Brain — Compliance Reference](shared-brain-compliance.md)** | For organisations evaluating deployment: GDPR (PII inventory, right to erasure procedure), IP modes (contributor_retains vs organisational), EU data residency, self-assessment checklist. |

---

## 15c. Your brain on your phone (Claude & ChatGPT)

*(v4.21.0)* **Claude and ChatGPT on your phone and on the web can read your brain.** (In Setup it is the row **Claude & ChatGPT**, with the line *on your phone and the web* under it. It was named “Phone & web” until v4.21.0.) You open the Claude app on your phone, or claude.ai or chatgpt.com in a browser, and ask: *"What does my brain say about pricing?"* or *"Where did we leave the website project?"*. The answer comes from your own pages and your own projects.

Until v4.21.0 this was not possible: The Curator runs on your computer, and a website or a phone cannot start a program there. A small server of your own closes that gap: it runs on your own free Cloudflare account and reads the copy of your brain that [Backup](#15-backup-across-computers) already keeps on GitHub.

```
 Claude or ChatGPT  (your phone, or claude.ai / chatgpt.com)
        │  asks a question, signed in with a pairing code
        ▼
 Your server  on YOUR free Cloudflare account
   https://curator-xxxxxx.<your-name>.workers.dev/mcp
        │  reads only (a GitHub token that can only read)
        ▼
 Your private Backup repository on GitHub
   your domains, as Backup sends them
   + a hidden branch "curator-cloud": a search index The Curator makes after each backup
        ▲
        │  Back up now (or automatic backup)
 The Curator on your computer  (Setup › Connect your AI agent › Claude & ChatGPT)
```

**Four things to know before you start:**

- **It only reads.** Claude and ChatGPT can search your pages, read them and read where a project stands. They cannot add, change, save or delete anything. Saving a handoff or adding to your wiki stays on your computer.
- **It reads your last backup, not your computer.** Your computer can be off. The phone sees your brain as of your last backup, and every answer says so: *"as of backup 10:42 on 20 Dec 2026, from Studio Mac"*. What you changed after that backup is not there yet.
- **Nothing of yours passes through us.** Your pages travel only between your GitHub, your Cloudflare account and the AI you ask (Anthropic or OpenAI). The Curator's maker runs no server and sees nothing.
- **You need Backup first.** Your server reads the copy Backup keeps on GitHub. If Backup is not ready, a note stands above step 1, for example *Your Backup is not on GitHub yet.*, with one button, **Open Backup** ([§15](#15-backup-across-computers)). Put Backup on GitHub and back up once, then come back.

### What it costs

| What | Cost |
|---|---|
| A Cloudflare account | Free. Sign up with an email address; the free plan needs no card |
| Your server on it | Free, on Cloudflare's free plan |
| A GitHub token that can only read your Backup repository | Free. You make it on GitHub in one minute |
| Your time | About 10 minutes, once |
| Claude or ChatGPT | The plan you already have. Adding your own server (a "custom connector") is something Claude and ChatGPT decide per plan, see [step 4](#step-4-add-it-to-an-app) |

The Curator's maker charges nothing and hosts nothing.

**One thing to know about the free plan: speed.** Cloudflare's free plan gives your server only a few thousandths of a second of computing time per question. A server that has been idle starts cold, and a cold start is the slowest case. On a small or medium brain this is fine. On a very large brain (thousands of pages in many domains) Cloudflare can now and then refuse one question with **Error 1102** (the server used more computing time than the free plan allows). Ask again: the second try usually works, because the server is then warm. If it keeps happening, the remedy is Cloudflare's **Workers Paid** plan (a few dollars a month, set on Cloudflare, nothing to change in The Curator). Nothing is lost and nothing is shown to anyone else when this happens.

### Where to find it

Open **Setup** (the bottom entry of the rail) › **Connect your AI agent**. In the list of agents, the last row is **Claude & ChatGPT · on your phone and the web**. It says **Not set up** with an empty ring until you set it up: it is optional, so it is never counted in *Setup · N left* and never asks for you on Home.

There are two more ways in:
- Under the list of agent harnesses, the line *Claude or ChatGPT on your phone or the web?* has **Set up Claude & ChatGPT**.
- On **Home**, the map **How your knowledge moves** has a **Claude & ChatGPT** place under *Elsewhere*. Press it to open the same flow. Without Backup it says *Set up Backup first*.

The flow has **five steps** on a steps rail at its top: **What it reads · GitHub token · Cloudflare · Add to an app · Checking**. When all three checks of step 5 are green, the rail shows five ticks, then **Done**. In steps 2 and 3, **Back** at the top returns one step: your ticks stay, and a token you pasted is cleared, so it is never kept on the screen.

### Step 1: What it reads

![Step 1: your domains, all ticked](images/curator-phone-1-what-it-reads.png)

*(Invented data.)*

1. Read the first line: *Claude and ChatGPT on your phone and the web read your brain, through a small server on your own free Cloudflare account. They can’t change anything.*
2. Your domains are listed, **all ticked**. **Untick** each domain your phone must not read. An unticked domain is left out of everything the server holds: no page, no project, not even its name.
3. *Shared Brain copies are never included.* A Shared Brain's read-only copy is never on your phone, whatever you tick.
4. Press **Continue**. With nothing ticked the button waits and says *Tick at least one domain.*

### Step 2: A GitHub token that can only read

![Step 2: the GitHub token, filled in for you](images/curator-phone-2-github-token.png)

Your server needs to read your Backup repository on GitHub, so it needs a GitHub token. This one can **only read**, and only your Backup repository. It is kept in **Setup › GitHub access** as the row **Claude & ChatGPT** (with every other GitHub token, [§5](#github-access)).

1. **Open GitHub.** Press **Create the token on GitHub**. GitHub's own page *New fine-grained personal access token* opens, already filled in:
   - **Token name:** *The Curator Claude and ChatGPT*
   - **Resource owner:** the account that owns your Backup repository
   - **Expiration:** 365 days
   - **Repository permissions › Contents:** *Read-only* (GitHub adds *Metadata: Read-only* by itself)

   The step shows the same as ticks: *Filled in for you: owner …, only reads, lasts one year.* The ⓘ beside the step's first line opens a small drawing of GitHub's page with the buttons you press, numbered.
2. **On GitHub, pick this repository.** Under **Repository access**, choose **Only select repositories** and pick your Backup repository (the step names it, for example *my-knowledge*). Then press **Generate token** at the foot of GitHub's page, and **copy** the token GitHub shows (it starts with `github_pat_`). GitHub shows it only once.
3. **Paste it here.** Paste it into the field in The Curator. It is checked with GitHub at once: you see *Opens my-knowledge* and how long it works (*Works until 20 Dec 2027*). It is checked before it is saved, and never shown again.
4. Press **Save and continue**.

**Already have one?** If a working Claude & ChatGPT token is already saved (for example you set it up before and removed only the server), the step says *Saved in GitHub access as "Claude & ChatGPT"* with its end date, and **Continue**.

**If the check says no:**

| What you see | What to do |
|---|---|
| *That doesn't look like a whole GitHub token* | Copy it again on GitHub: the whole line, starting with `github_pat_`, and paste it again |
| *GitHub doesn't know this token* | Copy the whole token. If you closed GitHub's page before copying, create a new one |
| *It cannot open my-knowledge* | On GitHub, open the token, pick your Backup repository under *Only select repositories* and press **Update**; then paste the token here again. In an organization, an owner may have to approve the token first |
| *GitHub could not be reached* or *GitHub asks to wait a little* | Check your internet connection, wait a moment, then paste the token again |

### Step 3: Your free Cloudflare account

![Step 3: the Cloudflare token, filled in for you](images/curator-phone-3-cloudflare.png)

The Curator creates your server on your own Cloudflare account. For that it needs a Cloudflare token **once**: it is used for this one press and **not kept**.

**No Cloudflare account yet?** Press **Sign up free (email only)** in the step. Cloudflare's sign-up page opens: give an email address and a password, confirm the email Cloudflare sends you, then come back to The Curator. Nothing else on Cloudflare needs setting up by hand.

1. **Open Cloudflare.** Press **Create the Cloudflare token**. Cloudflare's page *Create Custom Token* opens with everything filled in. The step shows the same as ticks: *Filled in for you: Workers Scripts · Edit, Workers KV Storage · Edit, Account Settings · Read, name The Curator - Claude and ChatGPT.* (Cloudflare asks you to sign in first if you are not signed in.) The ⓘ opens a drawing of Cloudflare's page with the buttons you press.
2. **On Cloudflare, you do:** press **Continue to summary**, then **Create Token**, then **Copy**. Cloudflare shows the token only once.
3. **Paste it here.** Paste it into the field. The Curator checks at once that it looks like a whole Cloudflare token (*That doesn't look like a Cloudflare token…* when it does not; copy the whole line again). It is checked with Cloudflare when you press the button, and never shown again.
4. Press **Create my server**. A progress line ticks each step, in about half a minute:
   - *Checking the Cloudflare token*
   - *Finding your account and workers.dev address*
   - *Creating the sign-in storage*
   - *Sending your server*
   - *Giving it its keys*
   - *Opening its address*
   - *Checking that it answers*

When it has finished, the token field is emptied and the flow goes to step 4. The same press also **sends your index** (the search copy of your brain that your server reads), so you do not wait for a backup. If a backup is running at that moment, step 5 says so and the index goes with your next **Back up now**.

**What the three permissions are for:** *Workers Scripts · Edit* lets The Curator send your server (and later update or delete it); *Workers KV Storage · Edit* creates the small storage your server keeps sign-ins in; *Account Settings · Read* finds your account and your workers.dev address. Nothing else on your Cloudflare account is touched.

**If it stops:**

| What you see | What to do |
|---|---|
| *This token reaches more than one Cloudflare account* | The step lists your accounts. Press the one your server should live on, then **Create my server** again |
| *Your Cloudflare account has no workers.dev address yet* | In Cloudflare, open **Workers & Pages** once and choose your workers.dev name. Come back and press again |
| *This Cloudflare token is missing a permission The Curator needs* | Create the token again with **Create the Cloudflare token**: the link fills in all three |
| *This token reaches no Cloudflare account* | Create it again and leave *Account Resources* on *All accounts* |
| *Cloudflare did not accept this token* / *…is switched off or has ended* | Create a new token and paste it |
| *Your Cloudflare account has reached a limit of the free plan* | In Cloudflare, delete a Worker or a KV namespace you no longer use, then press again |
| *Cloudflare asked us to slow down* / *had a problem on its side* | Wait a minute (or a few), then press again |
| *Cloudflare could not be reached* | Check this computer's internet connection and press again |
| *This copy of The Curator is incomplete: the server it should send is missing* | Version 4.21.0 of the Mac and Windows apps had this fault. Update to 4.21.1 or newer (Settings › General › *Check for updates*). On a newer version, download the app again from the [latest release](https://github.com/talirezun/the-curator/releases/latest) and install it over the old copy: your pages, keys and settings stay. Then press **Create my server** again |
| *Your server was created, but it does not answer yet* | A new workers.dev address can take a minute or two. The flow goes on to step 4; press **Check again** in step 5 |

If anything fails before the server answers, The Curator takes back what that press made on Cloudflare, so nothing half-made is left behind.

### Step 4: Add it to an app

![Step 4: your server's name and address, and the pairing code](images/curator-phone-4-add-to-claude.png)

*Your server is ready. Add it to Claude, ChatGPT or both, on the web: the phone app of the same account then has it too. Each app signs in with its own pairing code.*

The step shows your server's **Name** (*My Curator*) and **Address** (`https://curator-xxxxxx.<your-name>.workers.dev/mcp`), each with **Copy**. You add the address **once, on the web**, on this computer. Then it is on your phone too. Below them are two steps, one for each app. Do one or both.

**One code signs in one app.** Claude and ChatGPT each need their own pairing code. Press **Show a code for Claude**, sign Claude in, and only then press **Show a code for ChatGPT**. A code works once.

**Step 1: Claude** (claude.ai):

1. Press **Copy** beside the Address.
2. Press **Open claude.ai**. It opens claude.ai's connector settings: **Settings › Connectors**. (On some accounts the menu is called **Customize › Connectors**.)
3. Press **Add custom connector**.
4. Paste the Address as the **Server URL**, then press **Add** and **Connect**. Claude reads the rest from your server: the name *My Curator* (*"The server supplied this name. Check it before you add."*).
5. **Leave as it is:** **Sign-in method** on **OAuth (Detected)** and **OAuth client** on *Claude’s OAuth client*. **Never choose No sign-in**: your server answers only an app that signed in with a pairing code.
6. Claude may say ***“This connector isn’t verified by Anthropic”***. That is expected: the server is your own. Press **Connect**.
7. Claude then asks for a pairing code. A sign-in page from **your own server** opens, titled with the app's name, for example **Connect Claude to My Curator**. It says *It can only read: it cannot change anything*.
8. Back in The Curator, press **Show a code for Claude**. A code of 8 digits appears in a box under this step, in large type, for example **4821 7730**, with **Copy**. The box says *For Claude. Type it on your server’s sign-in page and press Allow. It works once, until 10:52.*
9. Type the code into **Pairing code** on the sign-in page and press **Allow**.

<!-- SCREENSHOT: curator-phone-claude-form.png — the claude.ai "Add custom connector" form with the Address pasted, Sign-in method OAuth (Detected) -->
<!-- SCREENSHOT: curator-phone-signin.png — your server's sign-in page asking for the pairing code, with Allow -->

Claude now lists **My Curator** among your connectors.

**Step 2: ChatGPT** (chatgpt.com, on the web):

1. Press **Copy** beside the Address.
2. Press **Open chatgpt.com**, then open **Settings › Plugins** and press **Add custom MCP server**.
3. **Name:** type *My Curator* (or press **Copy** beside the Name in The Curator and paste). Icon and description are up to you.
4. **Connection:** **Server URL**, and paste the Address.
5. **Authentication:** **Leave as it is**, on **OAuth**. *Advanced OAuth settings* shows what ChatGPT found on your server; you change nothing there.
6. Tick **I understand…**, then press **Create as a plugin**.
7. ChatGPT then asks for a pairing code: the same kind of sign-in page from your own server opens. Press **Show a code for ChatGPT** in The Curator (this is a new code: Claude's was used up), type it and press **Allow**.

<!-- SCREENSHOT: curator-phone-chatgpt-form.png — the chatgpt.com "Add custom MCP server" form, Authentication OAuth, I understand ticked -->

If you do not see **Add custom MCP server**, your ChatGPT plan does not offer it: OpenAI decides that per plan. Claude works the same way on its own plans.

**On your phone there is nothing to do.** A connector added on the web is on your phone too, in the Claude app or the ChatGPT app signed in to the same account. Open a new chat on the phone and ask.

**Calm, expected messages:**
- Claude may say ***“This connector isn’t verified by Anthropic”***. That is expected: the server is your own, not a published one. The Curator shows it as a calm note in Claude's step. Press **Connect**.
- On the phone, each tool may say **Needs approval** the first time Claude wants to use it. Press allow. In the connector's settings you can set a tool to always allow; every tool only reads.

<!-- SCREENSHOT: curator-phone-on-phone.png — an answer in the Claude phone app that ends "as of backup HH:MM" -->

Press **Continue**.

**The pairing code, in detail.** The code comes from your own server and is shown only in The Curator, on the computer that set Claude & ChatGPT up, in a box under the step that asked. It works **once** and for **10 minutes**; the button then reads **Show a new code** and gives a fresh one. **One code signs in one app**, so Claude and ChatGPT each need their own. After **5 wrong tries** sign-in is locked for 15 minutes; a new code lifts the lock. You need a code each time you add your server to another app or account, and after **Sign out every app**. An app that has signed in stays signed in; one that has asked nothing for about two months, or after a year in any case, asks for a new code.

### Step 5: Checking

The same kind of live checklist as for every agent harness. Nothing asks your server again until you press.

| Line | Turns green when |
|---|---|
| **Your server answers** · version 2 | Your server on Cloudflare answers with the version this copy of The Curator sent |
| **Your index is there** · as of backup 10:42 on 20 Dec 2026 | The search index of your brain is on GitHub. It is sent by the set-up press in step 3. If it is not there yet, it says *Your index is not there yet · It is sent after your next backup.* |
| **A question has arrived** · last asked … | You asked something from Claude or ChatGPT. Until then: *No question has arrived yet · Ask something, for example "Use My Curator: list my domains", then check again.* |

**Your index is normally already there.** Step 3 sent it. If the line is still waiting (a backup was running, or GitHub did not answer), press **Back up now** on the Backup page: when your index is behind, **Back up now** sends it even if there is nothing new to back up. Automatic backup never sends it on its own. Then press **Check again**.

When all three are green, press **Done**. Setup says *Claude & ChatGPT is connected.*

### Using it

Open a new chat in Claude or ChatGPT, on the web or on your phone, and ask in your own words:

- *"Use My Curator: list my domains."*
- *"What does my brain say about the EU AI Act?"*
- *"Search my research domain for battery chemistry."*
- *"Where did we leave the website project?"* (it reads the project's brief and its latest handoff)

If Claude does not use My Curator by itself, say *"Use My Curator"* in the question, or check that My Curator is switched on for the chat in Claude's connector menu.

**Every answer says how fresh it is:** *"My Curator on your phone and the web, read only, as of backup 10:42 on 20 Dec 2026, from Studio Mac: changes made after that backup are not here yet."* The time is in your computer's time zone.

**What it can do, and what it cannot:**

| It can | It cannot |
|---|---|
| List your domains, search one domain or all of them, read a page, its summary, the pages that link to it and its neighbours, your tags and the shape of a domain | Add a source, save to your wiki, repair, merge or delete anything |
| List your projects and read a project's context: the brief, the latest handoff and the list of its documents | Save a handoff, a brief or a document (do that on your computer) |
| ChatGPT also gets **search** and **fetch**, the shape OpenAI asks for. A result links to the page in your Backup repository on GitHub, which only you can open | Read the original file behind a summary (originals are never backed up) |
| | Run Health or a duplicate scan (they cost AI money and read whole pages) |
| | Read a Shared Brain's copy, a domain you unticked, or another person's Team branch |
| | See what changed since your last backup |

These read tools have the same names, words and answers as on your computer, so an answer from your phone matches the one an agent harness gets at home. A few limits keep each question inside Cloudflare's free plan: a search may ask for at most 50 results (20 per domain when it searches every domain), and a question that would need too much of your brain at once is refused with a plain sentence such as *Ask a narrower question (one domain, fewer results, depth 1)*.

**Refusals on the phone, and their fixes.** Claude or ChatGPT passes on your server's own sentence:

| It says | What to do |
|---|---|
| *Your brain is not on your phone yet: The Curator publishes it after the next backup…* | On your computer press **Back up now** (it sends the index when it is behind), or **Change domains** and **Save and send the index**; then ask again |
| *GitHub refused the token your server reads with: it has ended or was removed.* | In The Curator, **Setup › GitHub access › Claude & ChatGPT**, **Replace…** the token. The new one is sent to your server at once; no Cloudflare token is needed |
| *The token your server reads with cannot see your Backup repository.* | Same row: check that the token includes your Backup repository |
| *Your phone copy was made by a newer Curator than this server reads.* | In The Curator, **Setup › Connect your AI agent › Claude & ChatGPT**, press **Update** |
| *Your phone copy was made by an older Curator than this server reads.* | After an update of The Curator changes the index format, back up once from a computer with the newest Curator (**Back up now**); the index is then rebuilt. If it was your server that is older, press **Update** in the row instead |
| Cloudflare shows **Error 1102** (a cold server on a very large brain on the free plan) | Ask again; if it keeps happening, move your Cloudflare account to **Workers Paid** |
| *GitHub asked your server to slow down* / *GitHub did not answer your server* | Wait a minute and ask again |
| *… is answered by The Curator on the owner's computer only. Ask again without it.* | The AI asked for an option only your computer answers; ask again in simpler words, or on your computer |
| *Domain "…" is not available here.* | You unticked it in step 1, or it is a Shared Brain copy |

### Once it is set up: the row in Setup

![Claude & ChatGPT, connected](images/curator-phone-connected.png)

Open **Setup › Connect your AI agent › Claude & ChatGPT** again. Opening it asks your server how it is (and only then: there is no timer). It shows one line, then one list, then one row of buttons.

**The line:** *Your server answers · as of backup 18:49 · last asked 2 min ago*: your server answers, the backup it reads, and when a question last arrived. Your server keeps only that time, never the question.

**The list:**
- **Name** and **Address**, each with **Copy**, to add your server to another app or account.
- **Reads**: the domains your server reads now. Press **Change** to see the same list as step 1 with your current ticks, tick or untick, then **Save and send the index** (or **Keep as it is** to change nothing). Your index is sent at once, and the row says *Saved. Your phone now reads the domains ticked here.* At least one domain must stay ticked, and a Shared Brain's copy is never offered. If a backup is running, it says so; press again when it has finished.

**The buttons**, in one row:
- **Show a code**: a pairing code for one app that signs in (see step 4; one code signs in one app).
- **Sign out every app**: every app that signed in is signed out at once (*Every app is signed out (2). Each signs in again with a new pairing code.*). Use it when you lose a phone or no longer trust a device. This version does not show which app is signed in.
- **Remove…** (below).

**Pro** adds one quiet line of facts: the server's name on Cloudflare, its version, when it was sent, and the domains it reads.

In the Setup list the row says **Connected** with *as of backup 10:42* under it.

**Update available.** When a newer Curator carries a newer server, the row says **Update available** and the page shows **◆ Update ›** with *Your server has an older version than this copy of The Curator.* Nothing updates by itself. Press it, then the same three Cloudflare steps as in step 3 (a fresh token from **Create the Cloudflare token**), then **Update my server**. Your server keeps its keys and its sign-ins. When it is done: *Your server is updated.*

**On another computer.** The settings of Claude & ChatGPT travel with Backup, so each of your computers on v4.21.0 or later keeps the index up to date after its own backups, and Home's map shows it there too. Pairing codes and **Sign out every app** work on the computer that set it up. Pressed elsewhere, they say *Pairing codes are shown on the computer that set up Claude & ChatGPT*; to move them to this computer, press **Update** here (with a Cloudflare token). A computer on an older Curator cannot update the index, so answers then stay at the last backup made from a newer one.

**Your GitHub token's year.** The token lasts one year. **GitHub access** shows how long it still works and needs you from 14 days before its end. Replace it there (**Replace…**): the new one goes straight to your server. While Claude & ChatGPT is on, its token cannot be removed in GitHub access; **Remove…** in Claude & ChatGPT removes both.

### Remove Claude & ChatGPT

![Remove: every effect, said before you press](images/curator-phone-remove.png)

1. Open **Setup › Connect your AI agent › Claude & ChatGPT** and press **Remove…**.
2. Read the first line: *Remove takes your server away. Claude and ChatGPT then read nothing.* Then the list. Each line says what will happen:
   - *Your server on Cloudflare will be deleted.*
   - *Its sign-in storage will be deleted.*
   - *The hidden index branch on GitHub will be deleted.*
   - *This computer forgets the server and its key.*
   - *This computer forgets the Claude & ChatGPT GitHub token.*
3. Under the heading **A new Cloudflare token deletes the server** the page explains: *The Cloudflare token that created your server was used once and not kept, for your safety. Deleting it needs a new one from the same filled-in page.* Do the same steps as in step 3: **Create the Cloudflare token**, **Continue to summary**, **Create Token**, **Copy**, paste.
4. Press **Remove Claude & ChatGPT** (red). Or press **Back** to go to the row without changing anything.
5. Each line gets its tick as it is done. Then the page says **Three things only you can do**, each with its own button:
   - **GitHub**: delete the token *The Curator Claude and ChatGPT*. **Open GitHub tokens** opens GitHub's token list.
   - **Claude**: Settings › Connectors › My Curator › **Remove**. **Open claude.ai** opens it.
   - **ChatGPT**: Settings › Plugins › My Curator › **Remove**. **Open chatgpt.com** opens it.
6. Press **Done**. Setup says *Claude & ChatGPT is removed.*

If a part could not be removed (*Some parts could not be removed yet*), the lines that are done keep their tick. Press **Remove again** with a token: what is already gone is skipped. While a backup is running, Remove waits: *A backup is running now. Wait until it has finished, then press again.*

If your server is already deleted and only the hidden index branch on GitHub is left (this computer was offline, or a backup was running), Setup says *Your server is deleted, but the hidden index branch on GitHub is not deleted yet.* Press **Remove the rest**: no Cloudflare token is needed. Until you do, the Claude & ChatGPT row says **Needs you**. Back up once afterwards, so your other computers learn that Claude & ChatGPT is off; until then they do not make the index branch again, because your server no longer answers.

### Privacy and safety

- **Your data stays in your accounts.** Your pages pass only through your GitHub repository, your Cloudflare account and the AI you ask (Anthropic or OpenAI, on their own terms, as with every question you ask them). The Curator's maker hosts nothing and receives nothing.
- **The address is not a secret.** Without a sign-in your server answers nothing. Sign-in needs a pairing code that only your computer shows, works once, ends after 10 minutes and locks after 5 wrong tries.
- **Read only, all the way down.** The GitHub token can only read your Backup repository; the server has no tool that writes; even text in your pages that tells an AI to do something cannot make it change anything. Each answer marks page text as your notes, not instructions.
- **What is on GitHub.** Besides your domains (as Backup already keeps them), a hidden branch `curator-cloud` holds the search index made from the domains you ticked. It never enters your knowledge folder, your other computers or your history; Remove deletes it.
- **No logs.** Your server keeps no log of questions. It keeps the time of the last question, your sign-ins and the pairing code (stored scrambled, never as the code itself).
- **The Cloudflare token is used once.** It is sent to Cloudflare for the one press and forgotten. Your server's own key stays in a file on this computer that only you can read, never backed up.
- **Lost a phone?** Press **Sign out every app**. To stop all reading at once, delete the Claude & ChatGPT token on GitHub.

### Not in this version

- **No writes from the phone.** Saving a handoff or adding to your wiki from the phone is planned for a later version.
- No original files, no Health, no Shared Brain copies, no Team branches on the phone.
- No Gemini.
- No address of your own (the address is on workers.dev).
- No automatic updates of your server: **Update** is your press.
- No version hosted by us, for people who would rather not use Cloudflare.
- The phone does not see what changed after your last backup.
- Pairing codes are shown only on the computer that set Claude & ChatGPT up (or the one that pressed **Update** last).

**For developers:** how the index, the server, the deploy and the sign-in are built is in [architecture.md › Claude & ChatGPT](architecture.md#claude--chatgpt-the-cloud-connector-v4210) and [docs/dev/cloud-index.md](dev/cloud-index.md).

---

## 16. Settings

**Settings has four tabs: General · AI model & keys · Knowledge folder · Trash.** It holds preferences only. Nothing is connected here; [Setup](#5-first-run--the-setup-panel) does that.

<a id="every-section-is-the-same-shape"></a><a id="the-page-is-four-numbered-steps"></a>

### The page — one sentence and four tabs

**Settings** is the gear at the bottom of the rail (**⌘,** in the Mac app). One sentence at the top says how this install stands: *"Up to date — v4.19.0. Your knowledge builds on Flash Lite 3.5 (Gemini). 3 things in the trash."* It may also say that an update waits, that an API key is missing, or that another model answers in place of yours.

| Tab | What you find there |
|---|---|
| **General** | Updates, text size, the menu bar icon, the map, the domain your agents write to by default, the system check |
| **AI model & keys** | Your API keys, the model that builds your knowledge, what Ask costs, spending limits |
| **Knowledge folder** | Where your domains live |
| **Trash** | What you deleted, until you restore it or delete it forever |

Every tab has the same shape: a short heading for each part, and one card of rows under it. A row is a name, one line of detail, and one control at its right: a switch, a choice of a few options, a list, or a button. The **ⓘ** beside **Settings** says what the open tab is for, and an **ⓘ** beside a heading or a row explains that part. The page opens on the tab you used last; a button elsewhere that sends you here opens the right one.

**Simple and Pro show the same rows.** Pro adds a figure or a picker inside a row, never a second layout. Three tasks need Pro: testing a model on your own pages, the full list of models, and changing the spending limits. Warnings, costs and results are always in both.

### General — updates, appearance, Pro and the system check

| Row | What it does |
|---|---|
| **This app › Software update** | Which version runs and whether a newer one exists, with **Check for updates**. While an update waits, the row shows only its install button. Its **ⓘ** is **Going back to an earlier version**. Pro adds this install's facts to the same line |
| **Appearance** | **Text size**, **Map beside Ask** (**Auto · Full · Light · Off**, [§9](#how-much-the-map-draws-on-this-computer); its **ⓘ** says what each costs the computer) and **Menu bar icon** (**Tray icon** on Windows) |
| **Agents › Default domain for agents** | [Below](#default-domain-for-writes) |
| **Checks › System check** | **Run system check**, with its result under the row |

#### Appearance

- **Text size**: four steps, for the whole app. Icons and buttons keep their size.
- **Menu bar icon** *(Mac app)* or **Tray icon** *(Windows app)*: a switch, off by default. While it is on, a second switch under it hides the Dock icon. What it shows, and why a new icon sometimes does not appear, is in [§6b](#6b-the-menu-bar-icon-mac-app); a short form of that warning stands under the card while it is on. A browser install has none, and the row says so.

The light and dark theme and **Pro** are on the rail.

> **If your system asks for reduced motion**, The Curator follows it. Only the progress ring of a running add keeps turning: it is the sign that a paid job is still working.

#### System check

It answers *is the app itself set up correctly?*, and when something fails, whether the cause is your setup or your AI provider.

- **Run system check** is free, uses no network and never reads your wiki. It looks at the version, which install this is, your API key, the knowledge folder, your settings files, `git`, Backup and the log. Simple shows a summary and every check that failed or needs you; Pro shows all of them in a table.
- **Verify AI connection** is on **AI model & keys**, under your keys: it makes one tiny paid call to your provider and asks first, with the price. It then says which model answered and how fast, or the exact error. That tells a wrong key from a provider that is down.

> **Mac app:** the **Git** row says *Not required by this build* and does not warn when `git` is missing, but **Backup needs it**. If Backup fails on a computer that never had developer tools, look there first ([§18](#18-troubleshooting)).

> **System check or Health?** System check: is the app working? [Health](#17-wiki-health): is my wiki clean? Details: [system-check.md](system-check.md).

#### Version and updates

**Settings › General › Check for updates** asks GitHub for the newest release and offers what to do. How an update works depends on your install; Pro's **This install** line names yours. Your wiki, settings and keys are never part of an update.

##### The browser install — updates are applied in place

If a newer version exists, press the install button and confirm with **Install and restart**. The page reloads by itself when the new version runs. Don't quit until it has finished. This works on macOS, Windows and Linux. In a terminal: `cd ~/the-curator && git pull && npm install`, then restart the server.

If the copy here is *newer* than the published one (because you work on the code), no update is offered: it would throw your own version away.

*"Restart needed to finish the update"* means that the files are new but the old program still runs. Quit The Curator and start it again.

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

You download the app only once. After that it fetches a whole new copy of itself, checks it and swaps it in.

| On screen | What has happened | What you do |
|---|---|---|
| **Update available** | Nothing yet | **Download and install**, or **Open the download page** to do it by hand |
| **Downloading**, with the size and percent | The new copy is arriving beside the old one | Nothing; keep using the app |
| **Update ready to install** | It is downloaded and checked. **Nothing has been replaced** | **Restart and finish** |
| The app restarts | The swap, in a few seconds | Nothing |

- **Leaving the page does not stop it**, and there is no cancel button.
- **It waits for your work.** You cannot start adding a source while the download runs, and if something is being written when you press **Restart and finish**, the app waits.
- **There is no security warning** on an update, unlike the first install.
- **What is checked:** the size and the sha256 fingerprint that GitHub publishes for the file, the version inside it, and that the app is intact. Apple has not checked the app; the protection is the fingerprint and the encrypted connection to GitHub.
- **If it fails**, the app says why, offers **Try again** and the download page, and the copy you are running keeps working. It tries a broken download three times by itself.
- **From the menu bar:** **The Curator → Check for Updates…** does the same and shows the same progress in a small window. Closing that window does not stop the update.
- A copy for Apple chips stays one, and a copy for Intel stays one.

Our automatic tests replace a test copy of the app, never a really installed one.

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
lag a few releases behind the newest commit on `main`. `git` ignores your
domains, API keys and settings, also where they lie inside that folder, so they are
never touched when you move between versions. To come back to the newest version afterward, just
check for updates again — the normal update flow takes you forward from wherever you
land.

**If you run the packaged Mac app**, going back means installing an older build instead
of running a git command — see [mac-app.md § Going back to an earlier
version](mac-app.md#going-back-to-an-earlier-version).

### AI model & keys — your keys, your model, what it costs

Warnings come first, in both layouts: another model answering in place of yours, a model that is no longer offered, a key that fails, and a note while something is being written (keys and the model cannot change then).

| | Simple | Pro adds |
|---|---|---|
| **Your AI model** | The model, what a typical article costs on it, where the choice came from | The model's id, and one line: its price per million tokens and what we measured; **Change…** and **Used by** |
| **Ask** | *Answers on Haiku 4.5*, what an answer costs, and *Pages chosen by ‹model›* | A picker for the model that chooses the pages |
| **All models** | – | Every model of every provider |
| **Providers** | One row for each: **Ready** or **Not connected**, the last four characters of the key, and **Add key** or **Replace key**; under them, **Verify AI connection** | – |
| **Spending limits** | Both limits in a sentence | The two fields |

<a id="1--connect-a-provider"></a>

#### Providers — your keys

1. Press **Add key** (or **Replace key**).
2. Paste the key and press **Save**.

The row opens in place with the key field. **Disconnect**, in the same open row, removes a key completely. **Test this key** *(OpenRouter)* asks whether the key is valid; it costs nothing and says nothing about a single model.

**The first key you save decides which provider builds your knowledge.** A second key changes nothing until you choose a model under **Your AI model**.

You can connect **Gemini**, **Anthropic** and **OpenRouter**. [§16b](#openrouter--one-key-two-lanes-and-a-model-list-you-refresh) says what is different about OpenRouter. Models on your own computer (Ollama, LM Studio) and OpenAI directly are not supported.

> Keys stay in `.curator-config.json` on this computer, readable only by you, and go only to the provider you call. They win over keys in `.env`. The Mac app and a browser install have separate files, so each needs the key once ([why](#moving-an-existing-wiki-into-the-app)).

<a id="2--your-ai-model"></a>

#### Your AI model

Adding sources, Health and **Save to wiki** all run on **this one model**.

- The picker lists every model measured for this job, from every provider you have connected. **Picking a model of another provider moves the bill to that provider.**
- The price is a range for a typical article, the same estimate that a domain's **Add** tab shows. Pro adds the exact rates and when they were checked.
- **Where the choice came from**:

| The page says | It means |
|---|---|
| *follows the app default* | You have not chosen; an update may move you to a newer model |
| *You chose this one* | Updates leave it alone. **Follow the app default** undoes it |
| *Set by `LLM_MODEL`* | A setting outside the app wins over what you click here |
| *not the one running* | Your choice could not be used; pick again |

- **Cheapest measured** and **Recommended for add** name a model with its reason, each with **Use it**.

<a id="3--chat"></a>

#### Ask — what an answer costs

Ask can use **any** model you have connected, because a bad answer costs only that answer. You choose it in the question box, with Pro on ([§9](#the-composer--length-and-model-selectors)); Ask remembers it on this computer. This row says which model answers next and what an answer costs. If it is a light model, a note names a stronger one.

<a id="4--all-models"></a>

#### All models (Pro)

Open **Every model, all providers** for one table: name, price in and out, context window, and whether it can build a wiki.

- **Filters** (All, Can build, Measured, Free, and price bands) and a search by name.
- **The arrow beside a name** opens what was measured.
- **Test on my knowledge** measures a model on your own pages: nine runs, with the price before you start. It writes nothing and you can stop it. → [How it works](#test-a-model-on-your-own-wiki)
- **Worth testing for this job**: at most five models that could be worth a test.
- **Model lists**: when each provider's list was last refreshed, with a button to refresh or check it.

Prices are exact. If OpenRouter's current price is higher than the one we noted, every estimate uses the higher one.

#### If a model gets retired underneath you

Providers retire models. If yours does not answer, the app uses the next one of a short fixed list, so everything goes on working, and **tells you**: an amber **Using fallback model** stands at the top of this tab, with both names and a line when the new one costs more. On Gemini, every fallback costs more than the default. While it runs, every estimate names the model that really answers.

Update the app ([Version and updates](#version-and-updates)); a new release names a current model. If you plan a large add, pick a model yourself first. More: [model-lifecycle.md](model-lifecycle.md).

#### When the build model is no longer offered at all

If a check of the provider's list finds that your model is gone, three places say so: this tab (**Pick another build model**), a line in Ask, and the Add tab (*The build model is gone*) instead of an ordinary error. Choose another under **Your AI model**; that fixes all of them. If the list could not be checked, the app says nothing: not knowing is not the same as gone.

<a id="health--scan-limits"></a>

#### Spending limits (Pro)

They limit one thing: the paid comparison of pages in [Health](#17-wiki-health). The free check has no limit.

| Setting | Default | Change it when |
|---|---|---|
| **Cost ceiling per scan** | 200,000 tokens, about $0.03 on a low-cost Gemini model | A comparison refuses to start on a large wiki |
| **Maximum candidate pairs per scan** | 500 | You want a wider look, or a cheaper first one |

A comparison estimates its cost first. **Over the ceiling it does not start, and nothing is spent.** Health then offers **Open scan limits**, which leads here. A large domain needs several runs; each goes on with pairs not checked before. Limits that cannot be changed: [ai-health.md](ai-health.md#scale-caps-baked-into-the-code).

<a id="knowledge-base-folder"></a>

### Knowledge folder — where your domains live

One row with the path, **Copy** and **Choose folder**, and how many domains and pages are in it (**Your brain** lists them, so this tab does not). Every domain is a folder of plain Markdown: open this folder in Obsidian with *Open folder as vault* and you see the graph.

**Choosing another folder only points The Curator at it.** Nothing is copied or moved; move the folder yourself in Finder or Explorer first. It works at once, without a restart.

**You cannot change it** while something is being written to your wiki, or **while Backup is connected**: Backup keeps one folder. To change it, open **Backup**, press **Disconnect**, change the folder and connect again. If the folder changed in some other way, Backup stops before it sends anything and names the folder it belongs to.

| | Where it starts |
|---|---|
| **The Mac app** | `~/Library/Application Support/The Curator/domains` |
| **The Windows app** | `%LOCALAPPDATA%\TheCurator\App\domains` |
| **The browser install** | your install folder, e.g. `~/the-curator/domains` |

- **If no folder window opens**, a field appears: paste the full path and press **Use this folder**.
- **On Windows** the folder is checked against Windows' own rules (OneDrive, Controlled folder access, long paths, reserved names, network drives). A refusal says what is wrong; what to do is in [windows-app.md](windows-app.md#choosing-a-folder) and [errors.md](errors.md#choosing-a-folder-on-windows).
- **Your brain** has the same action, **Use existing folder**, while it has no domain.

#### Pick the folder that CONTAINS your domains

A knowledge folder holds **one folder per domain**, and each of those holds a `CLAUDE.md` and a `wiki/`. Pick the parent:

```
the-curator/
└── domains/          ← ✅ PICK THIS ONE
    ├── articles/     ← ❌ not this
    │   ├── CLAUDE.md
    │   └── wiki/
    ├── business/
    └── projects/
```

If you pick `articles`, the app looks inside it for domains and shows an empty list. It cannot tell why a folder is empty (wrong level, wrong folder, a drive that is not connected), so it says where it looked and offers **Go back to the previous folder**. That button only resets the setting; no file was ever moved. If your default domain does not exist in the new folder, choose it again under **General › Default domain for agents**.

#### Two installs, one knowledge folder

The Mac app and a browser install may use the same `domains/` folder, for example while you try the app.

- **Shared:** the folder and its Backup history. If one install already backs it up and you connect the other to the *same* repository, it joins that history. A *different* repository is refused ([details](sync.md#if-another-install-already-backs-up-this-folder)).
- **Not shared:** API keys, the GitHub token, the default domain, every other setting.
- **Use one at a time.** Nothing stops both from writing at once, and that can damage an add.

When a second Curator runs over the same folder, both windows show a banner at the top that says which one and on which port, by what it is: *the Windows app*, *the Mac app*, *the Linux app*, *an installed app* or *a terminal checkout* (the browser install). Before it warns, The Curator asks that port on this computer whether a Curator really answers there; a leftover note from a crashed or closed copy, or another program on that port, gives no banner and the note is removed. If the other copy does not answer in time, nothing is said. It only informs; nothing is blocked. It is checked when the page loads, and dismissing it lasts for that window. An ordinary quit clears it.

> ⚠️ **Closing the browser tab does not stop the browser install.** Its server goes on in the background. To stop it, right-click its Dock icon → **Quit**, or press `Ctrl + C` in the terminal you started it from.

> If your agents are connected and you change the folder in the **browser install**, their connection points to the old one; Setup then says **Needs you** with **Fix in Setup**. In the Mac app this cannot happen.

<a id="mcp-bridge--connect-a-client"></a>

### Agents — moved to Setup

Connecting agents, their skills and their instruction files are in **Setup › Connect your AI agent** ([§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)).

<a id="default-domain-for-mcp-writes"></a>

#### Default domain for writes

**General › Default domain for agents** decides where an agent saves when you say *"save this to my wiki"* and name no domain. With several domains, **Ask every time** is safer: pages written into the wrong wiki are easy to miss. With one domain, choose it.

#### The tool map — what your agents used

Every call an agent makes to The Curator is noted on this computer: the tool's name, the domain, whether it worked and how long it took. Never what you asked or what came back. It is never backed up or sent. Settings no longer shows it; `my-curator doctor` reads it, and [the MCP guide](mcp-user-guide.md) says where it is.

### Trash

Deleting a domain, a project or an agent's handoffs moves them to The Curator's trash. The tab shows how many things are in it, newest first: what each is, when it was deleted, what it held and how big it is. Pro adds the folder it came from.

Nothing empties the trash by itself. **Not everything you delete comes here:**

| What you removed | How to get it back |
|---|---|
| A domain, a project, handoffs | **Restore**, here, on the computer where you deleted it |
| A page that Health merged away | **Health › Recent changes › Undo**, for 30 days, on that computer |
| A change that Setup made to an agent harness | **Undo** in Setup, for 30 days, on that computer |
| A conversation in Ask | Not in the app |
| A brief you replaced by saving a new one | Not in the app |

For the last two, if a backup ran before, the old version is still in the history of your GitHub repository ([how to look back](sync.md#what-if-you-forget-to-back-up)).

**Restore** puts it back where it was. It never overwrites:

| On the row | Why | What to do |
|---|---|---|
| **Restore** | Its place is free | Press it |
| **Restore as ‹name›-restored** | Something with that name exists there now | Press it to get this one beside the other |
| No **Restore**, and a line about its domain or project | That was deleted too | Restore the domain or project first |
| A line that its origin cannot be read | It was deleted by a version before v3.76.0 | Move it by hand, below |

While something is being written to that domain, wait. **The trash is on this computer only**; Backup never sees it. What you restore is in your knowledge folder again, so the next backup carries it.

**Delete forever**, the bin on a row, is the one thing in The Curator that erases data for good. It says how much goes, and you type the name to confirm. There is no button that empties the whole trash.

**Restoring by hand.** The trash is a hidden folder, `.curator-trash`, in your Curator data folder; Pro shows its path at the foot of the tab. (In Finder, **⇧⌘.** shows hidden folders.)

| Entry | Move it into | Rename it to |
|---|---|---|
| `domains/<folder name>--<time>/` | your knowledge folder | the folder name |
| `projects/<domain>--<project>--<time>/` | `domains/<domain>/state/` | the project name |
| `scopes/<domain>--<project>--<name>--<time>/` (handoffs) | `domains/<domain>/state/<project>/`, or `domains/<domain>/state/` for the domain's own project | the name they were saved under |

A small `<entry>.origin.json` beside it says where it came from; you can delete that file afterwards.

## 16b. Choosing your AI model

You need not choose anything: the app starts on a low-cost model of the provider whose key you saved. This chapter is for when you want something better, cheaper or different.

On screen everything here is in **Settings › AI model & keys**. Simple has the picker and **Use it**; the prices per million tokens, **All models**, **Model lists** and **Test on my knowledge** are in Pro ([§16](#ai-model--keys--your-keys-your-model-what-it-costs)).

> **The defaults** are `gemini-3.5-flash-lite` (Gemini), `claude-haiku-4-5` (Anthropic) and `upstage/solar-pro4` (OpenRouter). With an Anthropic key the app **recommends Haiku 5.5** for adding sources; it is never chosen for you.
>
> **If your model was retired**, your choice moved forward and a note said so: Gemini 2.5 models to Flash Lite 3.5, older Claude models to Sonnet 5.5 or Opus 5.5, Granite and the free MiniMax M3 to Solar Pro 4.

<a id="ai-jobs-and-the-one-model-v3670"></a><a id="the-principle-two-jobs-not-one-setting-with-two-halves"></a>
### Two jobs, two choices

```mermaid
flowchart TD
    Q{What is the model<br/>being asked to do?}
    Q -->|Build the wiki| B[ONE model for the whole app,<br/>chosen in Settings.<br/>Only measured models]
    Q -->|Answer a question| C[Any model your key reaches,<br/>chosen in Ask.<br/>No measurement needed]
    B --> B3[At risk: wrong pages<br/>in your wiki, for good]
    C --> C3[At risk: one answer<br/>you can ask again]
```

| | **Building** | **Asking** |
|---|---|---|
| **Covers** | Adding sources, Health, Save to wiki, Shared Brain | Your questions in Ask |
| **You choose** | In **Settings**, once | In the question box, with Pro on, as often as you like |
| **Allowed** | Models measured for this work | Everything your key reaches |
| **Kept** | On this computer | In this browser, for every conversation |

- **What you pick in Ask never changes what your next add costs.** Ask's choice wins for Ask, the Settings choice for everything else.
- **There is one building model, not one per feature**, because Health must judge your pages the way they were written. Pro's **Used by** lists the jobs that run on it.
- **Every paid action says its price first**, on its button or in a line under it (*Runs on Flash Lite 3.5 · ≈6k tokens · ≈$0.002*), and afterwards what it really cost. Without an API key these actions stay visible but cannot be pressed.

<a id="why-a-sticky-ask-choice-is-safe--every-answer-names-the-model-that-produced-it"></a><a id="what-that-small-dollar-figure-next-to-the-model-name-means"></a>
### Every answer says who wrote it and what it cost

The name comes from the provider's own bill, not from your setting. If the model you asked for was not available, the answer says which one answered and that you pay for that one. The cost of an answer is fixed when it is written, so it stays right when prices change later; answers from before v3.72.0 show today's price and say so. If a cost is not known, nothing is shown, never $0.00.

The same question can cost a hundred times more on one model than on another. In one conversation the cheapest Gemini model answered for $0.0001 and Opus 5 for $0.01.

### Picking, pinning, and following the default

**Picking a model sets the provider too.** The list shows every model you can build with, from every key you saved.

**Picking today's default also counts as choosing it**: an update no longer moves you. **Follow the app default** undoes that. If a model you chose is withdrawn, the app builds with that provider's default and says so. The four sentences that say where a choice came from are in [§16](#your-ai-model).

### Why you can't change the model during an add

An add makes twenty calls or more. Changing the model in the middle would plan a document with one and write it with another, throw away the shared part that makes later calls cheaper, and make the cost figure wrong. So the button waits until the run is finished. Ask's own picker always works.

### The honest limits — what we have measured, and what we have not

| | How many | What that means |
|---|---|---|
| **Measured by us** | 14 in v4.19.0: 5 Gemini, 6 Claude, 3 through OpenRouter. The live list is in Settings | Nine runs each with the app's real instructions |
| **Reachable through OpenRouter** | About 200, changing daily | Price and limits come from OpenRouter. Nobody has tested how well they do this job |
| **Measured by you** | Any OpenRouter model | Your own evidence, marked as yours |

**Not measured means not measured, not bad.** There is no "best" sort, on purpose: price, size, age and maker all pointed the wrong way in our tests. One model passed every formal check, was fast, and returned nothing usable in nine of nine runs. You can sort by cheapest, dearest, newest and largest context window, because those are facts.

### Why these models — the selection criteria

Each was run against the app's real instructions with real text. Measured were the price as billed, the longest answer it can write, whether it thinks first (**thinking is billed as output**), how often its answer can be read by the app, and how many pages it plans from one document. A model that did badly is shown with the reason, not hidden; a model nobody has run for a job is not offered for that job.

### What a model row tells you

| On a row | Meaning |
|---|---|
| **measured by The Curator** | We ran it nine times for this job |
| **measured on your knowledge** | You ran it on your own pages and it came back clean |
| **not measured** | Nobody has run it here |
| **Building your knowledge** | The one model in use |
| **cheapest** | The least expensive one available |
| **out-performed** | Another model at the same price did better; the row names it |
| **failed on your knowledge** | You tested it and it did not work; kept so that you need not test it again |
| A price, or **free** | Per million tokens in and out, as billed today, with the date it was checked |

Below that is one plain line: first the reason for any warning, then how many pages it plans, then how fast it was. A warning is never hidden. Press the row for the full note.

<a id="rows-are-short-by-default-now-and-the-note-is-one-click-away"></a>
**Finding a model in a long list:** search by name or maker, sort, and filter by provider, price and whether it can build.

### Why some models are flagged

- **`gemini-3.5-flash-lite`** returned unreadable data in 2 of 9 runs in August 2026 and in none of 12 real adds in November. A rare failed add is possible.
- **`claude-haiku-5-5`** costs five times more on any call over 100,000 tokens, and the first call of an add into a large wiki is that big. The row says so, and every estimate counts it.

A model that is not fit for building cannot become your building model, whatever you click; you can still use it in Ask.

### OpenRouter — one key, two lanes, and a model list you refresh

**OpenRouter** gives you models of many companies through one key and one bill. Two things are different:

- **For building**, only the OpenRouter models that were measured are offered, by us or [by you](#test-a-model-on-your-own-wiki).
- **For Ask**, the app fetches OpenRouter's list and offers everything that passes a set of checks.

**Saving an OpenRouter key does not change what builds your knowledge.** Choose one of its models if you want that. If it is your only key, the whole app runs on it.

#### The measured models, and which to pick

| Model | Good for | Measured |
|---|---|---|
| **Solar Pro 4** (`upstage/solar-pro4`) | The OpenRouter default, best all-round | 9 of 9 runs clean, about 23 pages planned per document. $0.15 / $0.60 per 1M tokens, as billed |
| **GLM 5.3 Flash** (`z-ai/glm-5.3-flash`) | The cheapest, and the automatic backup | $0.03 / $0.24, but slow |
| **Kimi K2** (`moonshotai/kimi-k2-0905`) | A stronger one, recommended for Ask | $0.60 / $2.50 |

Fewer planned pages means a less detailed wiki from the same document. Prices come from real bills: one model was listed at a third of what it cost.

#### What each model did on real sources (7 Nov 2026)

Three real sources on an empty domain, one run each. "Facts" are details picked by hand that a reader would want kept.

| Model | Pages, long PDF | Facts kept: long PDF · short note · text file | Cost: the same three |
|---|---|---|---|
| **Gemini 3.1 Flash Lite** | 13 | 1/12 · 2/12 · 5/11 | $0.018 · $0.0025 · $0.012 |
| **Claude Haiku 5.5** | 19 | 11/12 · 7/12 · 10/11 | $0.018 · $0.003 · $0.014 |
| **Claude Sonnet 5.5** | not run | – · 11/12 · – | – · $0.061 · – |

Runs of one model differ a lot, so read each figure as a hint.

#### Facts captured on a large wiki (7 Nov 2026)

Six real sources added to a copy of a 3,407-page wiki, two runs each. 95 facts were written down before any model ran; two models judged without knowing who wrote the text.

| Model | Facts captured (judge A) | Strict judge B | Cost per source | Time per source |
|---|---|---|---|---|
| **Claude Haiku 5.5** | 88% | 78% | $0.020 | about 87 s |
| **Gemini 3.5 Flash Lite** (the Gemini default) | 39% | 24% | $0.033 | about 13 s |
| **Gemini 3.1 Flash Lite** | 28% | 16% | $0.026 | about 16 s |

This is why Haiku 5.5 is recommended for adding sources. It is one wiki and six sources, and Haiku 5.5 was also one of the judges; the stricter judge and a plain text search gave the same order.

<a id="why-two-standards--and-why-it-is-not-fussiness"></a><a id="can-the-app-just-test-a-model-for-you-now-mostly-yes--on-your-own-wiki"></a>

#### Test a model on your own wiki

If a model can be used in Ask but not for building, you can measure it yourself: **Settings › AI model & keys › All models › Test on my knowledge** *(Pro)*.

1. **A free estimate.** The app builds the real instructions from your own wiki. If a domain is too small for a fair test, it refuses.
2. **You confirm the time and the cost.** Nine runs take from six minutes to an hour, usually for less than a dollar.
3. **Nine runs.** Nothing is written to your wiki. The panel names the run that is going on, with a clock. **Stop** ends it; a stopped test is not kept.
4. **The result**, in words: *Done — no defect found in 9 runs. This model can now build your knowledge*, with **Use for building**, or how many runs failed and why.

How to read it:

- **"Repaired" is not a failure.** Some models wrap their answer in a way the app unpacks.
- **Nine clean runs are a good sign, not a proof**: a model that fails one time in three can still pass.
- **A run refused because the provider was busy counts as nothing**, neither good nor bad.
- **Look at the speed.** An add is forty calls or more, so minutes per call matter.

The model can then build **on this computer**; the result does not travel with Backup. It cannot overturn a bad result of ours. A failed test is kept too. If the model disappears from OpenRouter's list, the permission ends and the result stays.

<a id="what-the-test-panel-tells-you-while-it-runs"></a><a id="whats-checked-automatically-and-what-a-human-measures"></a>

#### What is refused automatically, before anyone measures anything

Some OpenRouter models never appear: those that cannot return structured data, whose price is known only after the call, whose name moves to a newer model by itself, that cannot write or hold enough (32,768 tokens for Ask, 131,072 for building), or that retire within 30 days. A model whose price rises with the size of a call is offered for Ask only.

Passing these checks means that nothing speaks against a model. It does not mean that it works.

#### Refreshing the model list

OpenRouter's list is fetched by itself when the app starts and the last one is more than 24 hours old. To do it now: **All models › Model lists**, then the refresh button *(Pro; only with an OpenRouter key saved in Settings)*. **Why models were left out** says how many each check removed. On 2 September 2026, 218 of 421 were left.

A refresh that fails leaves your list as it was. While something is being written to your wiki it has to wait. Fetched models are for Ask only, until somebody measures them.

#### Free models — real, useful, and not unlimited

- A free model is never chosen for you.
- They share one pool, so a free model can be busy although yours is the first request today.
- OpenRouter limits free requests per day; the app shows your account's own limit. One large add is 40 calls or more.
- With a negative balance, even free models refuse.

They show no price, and a spending cap does not apply to them.

#### Free models and privacy — an open question, honestly

Your questions contain parts of your notes, and OpenRouter passes them to another company. Your OpenRouter account has a setting for providers that may train on your data; the app changes nothing about it. We could not verify whether free models need that permission. **So this guide does not say that free models are private, nor that they are not.** For sensitive sources, read OpenRouter's current policy first. The app never lets OpenRouter swap the model or the provider.

<a id="where-the-key-is-stored"></a><a id="one-thing-that-no-longer-applies-the-old-interface"></a>
**The key** is kept like the others, in a file on this computer that only you can read. **Test this key** is free and says whether it works, whether the account is out of credit, or whether OpenRouter could not be asked.

### The two promotional prices

`gemini-3.7-flash` and `gemini-3.6-flash` cost **$0.75 / $3.75 per 1M tokens until 31 December 2026**, then **$1.50 / $7.50**. The app switches by itself on that day and shows the rise beside the price. **A model you chose stays chosen**, so if the low price was your reason, note the date.

### Cost, honestly

Among the Gemini and Claude models the price goes from $0.10 / $0.50 to $5 / $25 per 1M tokens. Every row carries its own.

- **The newest Claude models count more tokens.** Haiku 5.5, Sonnet 5, Sonnet 5.5, Opus 5 and Opus 5.5 made 1.33 times as many input tokens from the same text as Haiku 4.5. The rows say so; the price does not include it.
- **Haiku 5.5 has two prices**: $0.10 / $0.50 up to 100,000 tokens in one call, and $0.50 / $2.50 above. A question is far below that; the first call of an add into a wiki of 3,300 pages is above it. An ordinary add cost a fifth to a sixth of what it costs with Haiku 4.5; into the large wiki it still cost less.
- **Sonnet 5.5** costs the same as Sonnet 5 ($2 / $10) and plans more pages. **Opus 5.5** ($4 / $20) costs less than Opus 5 ($5 / $25).
- **Thinking is billed as output**, also when you do not see it.

### What isn't available

- **Models on your own computer** (Ollama, LM Studio) for the app's own work. You *can* let such a model read your wiki through the MCP ([§13](#option-c--my-curator-mcp-frontier-model-research-plus-writes-from-v252)).
- **OpenAI** directly. Some of its models are reachable through OpenRouter.
- **Gemini Pro**, left out because of its price.

### If you just want a recommendation

Your documents are not the ones that were tested. With that said:

- **You have an Anthropic key:** build with **Haiku 5.5**. It kept by far the most facts, for little money, but it is slower.
- **You have only a Gemini key:** the default is cheap and fast and keeps fewer facts. Use **Gemini 3.7 Flash** for your questions in Ask.
- **You want the most detailed wiki:** **Sonnet 5.5**, or an Opus model if cost does not matter.
- **A good split:** a cheap model for building, a stronger one for the hard questions.

---

## 17. Wiki health

**Health finds and repairs problems in one wiki.** Open **Your brain**, pick a domain and press its **Health** tab. The check is free, uses no AI, runs by itself and changes nothing.

At the top, **a ring counts your pages**: how many are fine, how many a free repair would fix, and how many wait for your choice, for example *284 pages fine · 16 pages in 3 free repairs · 12 pages in 3 choices*. Its centre says the share that is fine, rounded down, so *100%* really means all. **Check again** reads the wiki once more. Under the ring is one list.

- A page with a choice waiting counts there, even if it also needs a repair.
- The sidebar shows the same: **◆ N** when choices wait, **✓** when the wiki is clean, **○** when it was not checked yet or only free repairs are open.
- **In a read-only Shared Brain** you see the findings but no buttons: a repair would be overwritten by the next update. Repair it in your own domain and send it.
- What each AI action sends and costs, in detail: [ai-health.md](ai-health.md).

### The one list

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

| Part | What it promises |
|---|---|
| **Free repairs** | No AI, no cost, no page deleted. **Repair N pages · free** does them all, except the page list, which you see first |
| **Your choices ◆** | Only you can tell. A row that deletes a page says so before you press |
| **Not checked yet** | An offer: the AI can compare pages whose names differ |
| **Recent changes** | Every repair of the last 30 days on this computer, each with **Undo** |
| **Left as is** | What you decided to leave, each with **Bring back** |

A row's **›** opens its list on the right, where each item has its own action. Pro shows the same list as a table with **Affects** and **Last repair here**.

**Add publication dates** is a quiet row that appears when summaries state when their source was published. Recording that lets Ask answer *"my latest five articles"* by the real date. It is free. The drawer shows each date with the line it came from, and leaves out anything unclear; **Add N dates** writes one line into each summary and nothing else. **Undo** is in Recent changes.

### What it checks

| Row | What it means | What you can do |
|---|---|---|
| **Pages missing a link back** | A summary names a page that does not link back to it | Repair, free |
| **Links written with a folder name** | `[[concepts/rag]]` instead of `[[rag]]`; Obsidian shows these as two pages | Repair, free |
| **Summaries with untidy link lists** | [Below](#summary-link-lists-v3840) | Repair, free |
| **Broken links with a known target** | The link leads nowhere, and the check knows which page was meant | Repair, free |
| **The page list is out of date** | [Below](#index-gaps-and-rebuild-index-v3830) | **Preview the rebuild**, free |
| **Two pages may be the same** | Pairs the AI found | **Review…** ([below](#semantic-duplicates-v245)) |
| **Spelling variants** | `e-mail` and `email`, found by the AI and the names agree | Merge them together, after a question |
| **Same name in two folders** | `entities/google.md` and `concepts/google.md` | Merge; the entity page stays |
| **Nearly the same name** | `tali-rezun`, `talirezun`, `dr.-tali-rezun` | Merge ([below](#hyphen-variants--when-and-how-v301-beta3)) |
| **Pages nothing links to** | Not always a fault: later sources often link them | **Suggest links** (AI), or **Leave as is** |
| **Links to pages that don't exist** | Often a typo, or a page not written yet | **Find targets** (AI), or **Leave as is** |

If an older version garbled the name of an original file (*Block Labsâ€ OCC.pdf*), a quiet row says *N original file names are garbled · Repair… · free*. You see the new names first; it can be undone in **Recent changes**.

### What a press does

| You press | What happens |
|---|---|
| **Repair N pages · free** | It runs at once and says what it repaired. It never merges or deletes |
| **Merge · deletes ‹page›**, in a row's drawer | The drawer closes and a question opens under the row. Nothing is deleted until you say yes |
| **Review…** on two pages that may be the same | Both pages side by side ([the review desk](#semantic-duplicates-v245)) |
| **Leave as is** | The item stays in place with **Undo** and does not come back in later checks |
| A button with a price | A question first, with what is sent and what it costs. Then a plan (*Nothing is written yet.*), then **Add these links** or **Apply** |

The answer always appears where you pressed. Nothing above it moves. If something fails, the row says so and offers **Try again** until you act. While one repair runs on a domain, its other buttons wait; you can work on another domain meanwhile.

**Every change can be undone** in **Recent changes** for 30 days, on this computer, all or nothing. It refuses if one of the pages changed since. The copies it needs may take 256 MB; above that the oldest changes lose their **Undo** earlier. Adding sources and saving conversations are not part of this.

### The AI help lane

Three rows use AI, and each shows its price on the button:

| Row | What the AI does |
|---|---|
| **Links to pages that don't exist** | Simple mistakes are fixed without AI first. The AI then matches the rest to real pages; links that match nothing become plain text |
| **Pages nothing links to** | For each page it finds the page that should most naturally link to it and writes a short line there. Pages without a good match are left to you |
| **Possible duplicates** | It compares pages whose names differ ([below](#semantic-duplicates-v245)) |

You always see the plan before anything is written. The first time, the app tells you what leaves your computer. Without an API key these buttons stay visible but cannot be pressed; everything else works.

### Summary link lists (v3.84.0)

Every summary ends with two lists: **Entities Mentioned** and **Concepts Introduced or Referenced**. Older versions put everything into the first one and sometimes wrote a line twice. The repair keeps one of two equal lines and moves a line to the list its page belongs to. No link is removed, and nothing outside the two lists changes. New sources are filed correctly, so you need this once.

### Index gaps and Rebuild index (v3.83.0)

Every wiki has an `index.md` with one row per page. Your agents read it to see what the wiki contains, so a missing row means that they do not know the page. Before v3.83.0 many pages never got one; today a gap comes only from a deleted page or a backup that lost a row.

**Preview the rebuild** shows how many rows are added, removed and kept, and how large the file becomes. Then **Rebuild the list**, or **Discard**. It is free and uses no AI. Descriptions you have are kept word for word. If the wiki changed after the preview, it refuses and asks you to preview again. Pages whose name cannot be linked are listed, not skipped silently.

> **In Obsidian** a complete `index.md` is one big hub in the graph. Add `-file:index` to the graph's filter to hide it.

### How to use it (step by step)

1. Open the domain's **Health** tab.
2. Press **Repair N pages · free**.
3. Go through **Your choices**. Merge what is really the same; **Leave as is** what you meant.
4. If you like, let the AI help with the rest.
5. **Back up now**, so that your other computers get the result.

### When to run it

After a large batch of sources, when the graph in Obsidian looks messy, and about once a month. Health never touches your original files or your conversations.

### Hyphen variants — when and how (v3.0.1-beta.3+)

The AI sometimes writes one name in two ways: `dr.-tali-rezun` and `tali-rezun`, `talirezun` and `tali-rezun`, `the-curtain` and `curtain`. The app prevents most of this when it adds a source; the rest appears under **Nearly the same name**.

Press **Review…**, look at the list (the page that stays is named first: no title, most hyphens, shortest), then **Merge**. Each page's text moves into the one that stays, every link is pointed at it, and only then are the others deleted. The app checks that no line is lost, or refuses.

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

- **Headings move down a level under `## Merged from`** (`## Enforcement` becomes `### Enforcement`), so a later add treats the block as one section and leaves it alone. Nothing inside a code block changes.
- **Links to a heading or a block of the deleted page still work** in almost every case: the heading is on the kept page now, one level down, and a block id (`^abc`) moves as written. When a link names a heading or block the kept page does not show, the merge's outcome says how many (*2 links name a heading or block the kept page may not have.*).
- **Merging twice repeats nothing.**
- **A bullet with its own words stays, even when its link is already listed.** `- [[alice]] left in 2005` goes under `## Merged from` if the section has `- Founded by [[alice]]`.
- **The removed page's `created` and `updated` dates are not carried.** The kept page keeps its own.
- **The text is moved, not rewritten.** `## Merged from` can read like two pages side by side, and tidying it is yours to do.
- **A later add of the same page follows the [add rules](#when-the-ai-reuses-a-page-by-its-exact-name)**: it adds what is mostly new to the kept page and does not replace its text.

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

**Never changed:** a link inside a code block (fenced, or indented four spaces) or inline code (`` `[[old]]` ``), which is an example rather than a link (Health does not count those as links either, so one never shows up as broken), web addresses, a different page with a similar name, and anything in `.obsidian`, `.trash` or another dot-folder. A bare `[[old]]` that reaches a different page of the same name in another folder (Health reads `entities/` first, then `concepts/`) stays, because it never named the deleted page. Every file a merge changes, canvases included, is copied first, so **Undo** in Recent changes puts it back.

**A merge done by an old version** (before v3.91.1) kept less: the removed page's opening, prose and tables could be lost. The app cannot bring that text back. If Backup ran before the merge, git's history in your GitHub repository still has the old page.

### Semantic duplicates (v2.4.5+)

Some doubles only a reader can see: `rag` and `retrieval-augmented-generation`. The row **Possible duplicates** lets the AI compare pages whose names look alike or where one is the other's initials.

1. **Compare N pairs**, with its price, usually $0.005 to $0.03. One run takes the next 500 pairs; the answers are remembered on this computer, so the next run goes on from there and no pair is paid for twice. A large domain has thousands of pairs; on a very large one the 100,000 most alike are compared.
2. What it finds appears in **Your choices** as *Two pages may be the same*. Press **Review…**.

**The review desk** shows one pair at a time, both pages side by side:

```text
Pair 3 of 45   12 decided · 33 left                  Previous  Next  Done
(Different names)  The AI says: "Both pages describe the protection of…"
┌ Goes away ────────────────────┐ ┌ Stays ────────────────────────────┐
│ data-privacy                  │ │ privacy-and-data-protection       │
│ concepts · 4 links · 1.1 KB   │ │ concepts · 11 links · 3.4 KB      │
│ the page's text               │ │ the page's text                   │
│ Read full page                │ │ Read full page                    │
│ Keep this one instead         │ │                                   │
└───────────────────────────────┘ └───────────────────────────────────┘
[Keep both] [Merge into privacy-and-data-protection]
```

| Button | What it does |
|---|---|
| **Merge into ‹page›** | Merges, and deletes the page marked *Goes away* |
| **Keep both** | The pair does not come back. **Undo** is beside it; later it is under **Left as is** |
| **Keep this one instead** | Makes the other page the one that stays |
| **Next** · **Previous** | Moves on without deciding |
| **Done** | Back to the list. Undecided pairs wait for you |

**Why Merge opens late.** You must have had both pages on screen for a moment (half a second, two seconds on a touch screen). It also does not react to a pointer that already rested on it, and there is no keyboard shortcut. This is on purpose: 56 quick clicks on one spot once merged four pages nobody had read. If a page changed while you were reading it, the merge is refused and the new text is shown.

**When several pairs share pages**, the desk offers them as a family: first you choose the page that stays, then you decide about the others one by one. It says plainly when the AI never compared two pages: that A is like B and B like C does not mean that A is like C. **Keep all N apart** is for a family of different things that only look alike. You can stop at any time. A merge may settle other pairs at once; they are marked *settled by another merge*.

**Compare all N** does everything that is left as one job. It asks once, with pairs, price and, where we measured it, the time. **That one yes may be more than your limit for one run**, and the question says so when it is. It runs on while you work, shows what it has spent, and has **Pause**, **Resume** and **Stop**. It stops by itself at 120% of what you confirmed, also when a dearer model has to answer in place of yours (on a model without a published price, tokens are counted instead), pauses when your provider says that you are out of credit, and never starts again by itself after the app was closed. One such job runs at a time.

**Merging the spelling variants together.** Pairs like `hand-off` and `handoff`, where the AI was sure *and* the names are the same word, have their own row, **Spelling variants**. One question, then all of them.

**How good it is.** The AI is asked whether two pages are about *the same subject*, not whether they are related. On 100 real pairs, with Claude Opus 5.5 as the reference:

| Model | Called the same | Wrong, by the reference | Missed, by the reference |
|---|---|---|---|
| **Claude Haiku 5.5** | 32 | 6 | 4 |
| **Gemini 2.5 Flash Lite** (retired; the current default was not measured) | 19 to 25 | 4 to 6 | 9 to 17 |

One sample from one wiki. A light model misses more and may answer differently on another day. If that matters, choose a stronger model; every pair is then compared again and paid again.

**What it cannot find:** pages with no likeness in their names (`car` and `automobile`), and pages whose openings differ, because the AI reads only the first 500 characters of each. **Forget all comparisons**, in the row's drawer, throws the remembered answers away, so the next comparison starts over **and costs money again**. Pairs you kept apart stay apart. Pairs that could not be compared because a call failed are simply tried again in the next run.

The size of one run and its cost ceiling are in **Settings › AI model & keys › Spending limits** ([§16](#spending-limits-pro)). Over the ceiling a run does not start. All the details: [ai-health.md](ai-health.md).

### Persistent dismissals (v2.5.1+)

Not every finding is a fault. **Leave as is**, and **Keep both** at the review desk, set it aside for good: it does not appear in later checks. **Left as is**, at the end of the list, shows all of them, with **Bring back**. (**Cancel** inside a question only closes the question.)

This choice travels with Backup, so your other computers do not ask again. If one of the pages is renamed or deleted, the entry disappears by itself.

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
| *"GitHub did not accept the GitHub token saved for Backup…"* | Backup's GitHub token expired or was deleted. Nothing was lost | Replace it in [Setup › GitHub access](#github-access); **Fix in Setup** beside the message opens the row | [`sync-token-rejected`](errors.md#backup) |
| *"GitHub didn't accept the GitHub token for this Shared Brain…"* | The GitHub token a Shared Brain connection uses expired or was deleted | Replace it in [Setup › GitHub access](#github-access); **Fix in Setup** beside the message opens the row. You stay the same member | [`github-token-rejected`](errors.md#shared-brain) |
| *"[Provider] didn't accept the API key saved in The Curator…"* | The AI provider refused your key. That request was not charged | **Settings › AI model & keys › Replace key** | [`ai-key-rejected`](errors.md#ai-providers-and-keys) |
| *"Your [provider] account has run out of credit…"* | The account has no credit left. That request was not charged | Add credit on the provider's website, or switch provider in **Settings › AI model & keys** | [`ai-no-credit`](errors.md#ai-providers-and-keys) |
| *"The Curator isn't responding…"* | The page cannot reach the app: it is restarting, was closed, or the computer slept | Wait a few seconds and try again; if it does not come back, quit The Curator and open it again | [`server-unreachable`](errors.md#the-curator-itself) |
| *"The Curator was updated, but the previous version is still running…"* | The update is on disk, but the old version is still the one running | Quit The Curator and open it again | [`server-outdated`](errors.md#the-curator-itself) |

A message with **no code** was written for that one situation and explains itself (for example adding a source refused with *"Nothing was sent to the AI and nothing was charged"*, below). If a message keeps coming back, **Settings › General › Run system check**, then send the technical detail line to support.

### Mac app

**macOS refuses to open it — *"Apple could not verify 'The Curator' is free of malware"***

Expected at the first install, and nothing is broken: [First start, screen by screen](mac-app.md#first-start-screen-by-screen).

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
app cannot write the small launcher that Claude Desktop needs to start the MCP server. The fix
is the ordinary one — **drag The Curator into `/Applications`** (the `.dmg` includes a
shortcut for exactly this), then quit and reopen it, then re-run the setup
(**Fix in Setup**). Running the app straight out of `~/Downloads` has the same
problem, for the same reason.

**I turned on the menu bar icon and nothing appeared**

Three separate things can swallow a new menu bar icon on a modern Mac, and macOS gives the app
no way to find out which one happened — so it cannot tell you. Check all three: it may be
**pushed off the edge** behind the notch (quit some other menu bar apps and look again), a
**menu bar organiser** such as Bartender or Ice may have filed it into a hidden section, or the
**menu bar items permission** in System Settings → Privacy & Security may be withholding it.
[§6b](#6b-the-menu-bar-icon-mac-app) has the same list.

**I chose "On, hide the Dock icon" and the Dock icon is still there**

That is current behaviour, not a fault. The setting is remembered, and the app deliberately
does the safe half of it — menu bar icon on, Dock icon left alone — because the macOS call that
hides the Dock icon has a return path that is reported broken and could not be tested. See
[§6b](#6b-the-menu-bar-icon-mac-app).

**The app is heavy, or leaves files behind** *(v4.19.0)*

The desktop app keeps no web cache: it used to store a copy of the app's own pages and of your wiki and project replies at every launch (842 MB on one Mac), none of it ever used again. The first start after the update removes that old folder quietly, in the background; sign-ins and settings are not touched. A Time Machine or other backup made earlier may still hold the old copy. A hidden window does no page work, and the two once-a-minute background looks rest until something changes. Before each release the server's idle cost (processes started, bytes written, memory) is measured against a budget ([operations](dev/operations.md)); the Electron window itself is **not** measured by that check, and the packaged app was **not tested** for it.

**Backup fails in the app with a git error**

Backup uses `git`, and the app does not bundle one. On a Mac that has never had
developer tools installed there may not be one. Run `xcode-select --install` in Terminal
once, then try Backup again. The **Git** row in System check does not warn you about this in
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
| `.sharedbrain-config.json` (Shared Brain connections file) | Your Shared Brain connections and their tokens | Every connection: join each Shared Brain again. Your wiki pages and read-only copy domains are not touched |

Two ways out: **fix the file by hand** (open it in a text editor and correct the JSON; the banner clears when you come back to the window), or press **Start fresh** on the banner and confirm. Start fresh moves the damaged file aside (the kept copy stays) and the next save starts a new, empty one. If the banner says the app *can't open* the file, there is no Start fresh: check the file's permissions in The Curator's data folder, then quit The Curator and open it again. **System check** shows the same state in its settings-files row. In the browser install the data folder is the `the-curator` folder; for the apps see [mac-app.md](mac-app.md) and [windows-app.md](windows-app.md).

**"command not found: page" when I type `node src/server.js`**

Node.js is not installed, or the terminal can't find it. Download it from [nodejs.org](https://nodejs.org) (LTS version), install it, then close and reopen your terminal.

**"No LLM API key found" error when starting the server**

No API key is configured. Open the app in your browser and use **Settings › AI model & keys → Add key → Save** (the Setup panel links you straight there). If you prefer to use a file, check that `.env` exists in the `the-curator` folder with `GEMINI_API_KEY=your_key_here`.

**The server starts but `http://localhost:3333` shows "This site can't be reached"**

The server stopped or crashed. Go back to your terminal and run `node src/server.js` again.

**The app animates when I switch sections, and I don't want motion**

The Curator honours your operating system's **Reduce motion** setting. Turn it on (macOS: System Settings -> Accessibility -> Display -> Reduce motion) and every animation in the app stops: the section-change transition and the wizard panels. The progress ring is the one deliberate exception -- it stops rotating, but keeps a slow fade so you can still tell that a long job is running rather than stuck.

Ask's streamed text was never an animation and is unaffected: words appear as the model writes them, and there is no blinking cursor or typing effect to switch off.

You do not need to restart the app; the change applies as soon as you switch the setting.

**The interface looks completely different / I want the old one back**

You come from a version before v3.9.0. Nothing moved on disk: same domains, same wiki, same settings. Where things are now: [§7](#where-did-that-tab-go). The old interface was removed in v3.41.0.

**The app opens to a blank page, or a panel says "could not finish loading"**

Rare, but it can happen after an update if a file didn't download completely. Instead of an empty window you'll get a panel headed **"The Curator could not finish loading"**, with the technical error at the bottom.

**Your knowledge is not affected.** Every wiki page is a plain markdown file on your disk; a startup failure in the browser interface cannot touch them, and you can open your knowledge folder in Obsidian or a text editor while the app is broken.

Reload the page first — a partly-downloaded file usually fixes itself. If that keeps happening, quit The Curator and open it again — the server restarts and re-serves the app files (browser install: right-click the Dock icon → **Quit**; Mac app: `⌘Q`). If it still fails, report the error shown at the bottom of the panel.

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

**Add spins for a very long time then fails**

- Check your internet connection (the app needs to reach Google's API)
- Check that your Gemini API key is valid at [aistudio.google.com](https://aistudio.google.com)
- Try a smaller file first (under 50 pages) to confirm the setup works

**PDF text comes out garbled or empty**

The PDF is scanned (an image of a page, not real text). Copy the text manually and save it as a `.txt` file instead.

**Pages are not showing up in Obsidian after adding a source**

Press `Cmd/Ctrl + R` in Obsidian to force a refresh, or close and reopen the vault. Obsidian does not always detect new files automatically.

**Adding finished but there is no page for something the source was about**

See [*Why didn't the adding create a page for X?*](#why-didnt-the-ingest-create-a-page-for-x) in §8: check the adding's report (also in `wiki/log.md`), look for the page under a similar name or in the other folder, run Health, then re-add or ask your agent to create it. Ask cannot tell you why — it never sees how adding a source ran.

**Adding a source is refused with "Nothing was sent to the AI and nothing was charged"**

Before its first AI call, adding a source checks that it can save what it will be paid for. A wiki built elsewhere (Obsidian, Logseq, a plain folder) sometimes has a file where The Curator needs a folder (`wiki/entities`, `wiki/concepts`, `wiki/summaries`), a folder or a symbolic link where it keeps a file (`wiki/log.md`, `wiki/index.md`, the source's summary page), or a read-only folder. The message names the path and what to change; fix it and add again. A **missing** `log.md`, `index.md` or page folder is not a problem: the adding creates it. (Before this check, a domain without `log.md` failed at the very last step, after the AI calls.)

If something changes under a running add (a backup, another app) and one page cannot be saved, the report names that page and every other page is still written. If `log.md` cannot be updated at the end, the report says so and the pages stay saved.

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

Then click the Dock icon again. If the log shows a different error (e.g. a missing API key), open `http://localhost:3333` manually and the Setup panel will point you at the fix.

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

**`429 RESOURCE_EXHAUSTED` or `Rate limit exceeded` errors during add**

You are on Gemini's free tier and have hit a daily/per-minute quota — see [§19](#19-api-keys-cost--free-tier). The fix is either to wait (limits reset), batch your adds across days, or enable billing in [Google AI Studio](https://aistudio.google.com/app/apikey) so you move to the paid tier (still extremely cheap — typically €1–€10/month).

---

## 19. API keys, cost & free tier

The Curator is **free software**. What costs money is the AI provider behind your API key, and only for the features that use AI.

### Which features use tokens

| Uses your API key (paid) | Free, on this computer |
|---|---|
| **Adding a source**: by far the most | Reading pages, managing domains, the Map |
| **Ask**: every question | **Backup** and the fast lane |
| **Save to wiki** | Health's check and its **Free repairs** |
| **Health**: **Suggest links**, **Find targets**, **Compare pairs** | Every cost estimate |
| **Shared Brain**: **Send** and **Combine** | Projects, Tasks, the menu bar icon |
| **Verify AI connection** (about $0.0001) | The **MCP**: your agent's own plan pays for your agent |

**Every paid action shows its price before you press**, on its button or in the question it asks, and afterwards what it really cost.

### What is sent to your AI provider

Only the provider whose model you use gets anything, and only when you start one of these:

| You | What goes out |
|---|---|
| Add a source | Its text (at most 80,000 characters), the domain's `CLAUDE.md`, its page list and page names, and, for a source full of figures, short parts of the pages it updates. The file itself stays here |
| Ask | Your question, the last 20 messages, the pages it reads (at most 50), the titles or short cards of the others, and a pinned project's context |
| Save to wiki | The conversation, and the names of your pages |
| **Suggest links** · **Find targets** | The opening of each page, or the text around each link, and the names of your pages |
| **Compare pairs** | The first 500 characters of both pages |
| Shared Brain **Send** · **Combine** | The pages you send, to write their summaries · the places where two people differ |

Three things go elsewhere: **Backup** sends your knowledge folder to your own GitHub repository; a Shared Brain's summaries go to the group's repository; and what your **agent** reads through the MCP goes to that agent's own model.

### Provider comparison

| | **Gemini 3.5 Flash Lite** | **Claude Haiku 5.5** | **Claude Haiku 4.5** | **Solar Pro 4** (OpenRouter) |
|---|---|---|---|---|
| In The Curator | Gemini default | Recommended for adding, with an Anthropic key | Anthropic default | OpenRouter default |
| Price per 1M tokens, in / out | $0.30 / $2.50 | $0.10 / $0.50; five times that in a call over 100,000 tokens | $1.00 / $5.00 | $0.15 / $0.60 |
| Free tier | Yes, small | No | No | Some other models are free |
| Where to get a key | [aistudio.google.com](https://aistudio.google.com/app/apikey) | [console.anthropic.com](https://console.anthropic.com/) | the same | [openrouter.ai](https://openrouter.ai/settings/keys) |

Prices as of v4.19.0; the app shows the current ones. What each model keeps from your sources matters as much as its price: [§16b](#16b-choosing-your-ai-model).

### What the Gemini free tier actually gives you

Google limits the number of requests per minute and per day, and changes the numbers: [the current limits](https://ai.google.dev/gemini-api/docs/rate-limits). A short article needs one to four requests, a book 50 to 100. So the free tier is good for trying the app and adding a few articles. A long PDF usually fails partway with `429 RESOURCE_EXHAUSTED`. For more than that, turn on billing at Google.

### What pay-as-you-go actually costs (real numbers)

Measured in November 2026 on a wiki of 3,407 pages, six real sources: **$0.020 per source with Claude Haiku 5.5**, **$0.033 with Gemini 3.5 Flash Lite**. On a small wiki it is less.

So fifty sources a month cost one to two dollars, plus your questions at roughly $0.001 to $0.009 each on the default model.

### Per-ingest math (back-of-envelope)

A typical 10-page article on a small domain is about 10,000 tokens in and 5,000 out:

| | Gemini 3.5 Flash Lite | Claude Haiku 5.5 | Claude Haiku 4.5 |
|---|---|---|---|
| One add | about $0.016 | about $0.004 | about $0.035 |
| A hundred adds | about $1.60 | about $0.40 | about $3.50 |

Why your own figures differ:

- **The size of your wiki counts.** With every add the AI also gets the list of pages you already have, so that it links to them instead of making doubles. A short note on a large wiki can cost many times what it costs on an empty one. The estimate takes your wiki into account.
- **Long documents** are read in several calls. On Claude, the calls share a part that is billed at a lower rate, which saved about 30% of the cost of a typical long document.
- **Models that think** bill the thinking as output.
- On a very large wiki, only the part of the page list that fits the source is sent. Nothing the AI writes is dropped because of that.

### Practical guidance

1. **Try the app on Gemini's free tier**: a few sources, a few questions.
2. **Turn on billing before you add a batch or a book.**
3. **With an Anthropic key, build with Haiku 5.5.** It is the cheapest here and kept the most facts in our test.
4. **Set a budget alert** at your provider, so that nothing surprises you.
5. Don't worry about the cost of questions. Adding is what counts.

### What about MCP / Health / semantic dupe scans?

- The **MCP** makes no AI calls itself. Your agent (Claude, Codex and so on) runs on its own plan.
- Health's **check** is free. Its AI suggestions cost a fraction of a cent; comparing 500 pairs costs about $0.03, and asks first ([ai-health.md](ai-health.md)).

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
1. On Windows: do NOT install Node.js or clone. Open Windows PowerShell (not Command Prompt) and run the one-line installer `irm https://raw.githubusercontent.com/talirezun/the-curator/main/install.ps1 | iex` in it. It needs no administrator rights, brings its own Node.js and git, installs The Curator into the-curator in my user folder, adds "The Curator" and "Stop The Curator" icons and opens the app in the browser. Remind me that running the same line again repairs or updates it. Then skip to step 6.
2. On macOS: do NOT clone or build from source. Download the app for this Mac's chip: https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg (Apple chip) or https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg (Intel). Open the .dmg, copy "The Curator" into /Applications and open it. It is not notarised yet: if macOS blocks the first launch, tell me to approve it in System Settings → Privacy & Security → Open Anyway. Then skip to step 6.
3. On Linux: verify git and Node.js are installed (the current Node LTS recommended, 18 is the minimum); if not, install them with the system package manager.
4. git clone https://github.com/talirezun/the-curator.git into the user's home directory, then cd the-curator && npm install
5. Start the server with `CURATOR_NO_OPEN=1 npm start` (stopped with Ctrl+C) and remind me to open http://localhost:3333.
6. Once the app is open, let me complete the in-app setup (API key + first domain).
7. Tell me what to do if I want to back up my knowledge to my own GitHub with Backup (point me to docs/sync.md).
8. Afterwards tell me to open Setup › Connect your AI agent in The Curator to connect my agent harnesses.

Do not edit files outside the-curator folder (on Windows the installer also writes its own runtime and logs under %LOCALAPPDATA%\TheCurator and creates two icons; on macOS the app goes into /Applications; that is expected). Do not commit anything to my git config. Do not ask me for my API key — I will paste it into the app's Settings myself. After the install finishes, summarise what you did in 5 bullet points.
```

### What you should know

- Most agents will ask before running `npm install` and before launching the server. Approve those — they're the install.
- If the agent doesn't have permission to install Node.js system-wide, it will tell you. On Linux, `sudo apt install nodejs npm` (or your distro's equivalent) is enough.
- After the install, the **Setup** panel in the browser walks you through the rest. It asks which path you are setting up first; the second-brain path is API key, first domain, first add. The agent should not need to touch any of that.
- The agent doesn't replace this guide — when you want to understand what the app actually does, [§4 (API keys)](#4-get-your-api-key-gemini-claude-or-openrouter), [§13 (three ways to talk to your knowledge)](#13-three-ways-to-talk-to-your-knowledge-ask--obsidian--mcp), and [§19 (cost)](#19-api-keys-cost--free-tier) are the most important sections.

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
| 📖 [Knowledge Immortality (essay)](../research/articles/knowledge-immortality-second-brain.md) | The why — what a brain is, why markdown matters, and a section-by-section walkthrough of every part of the app |
| 🔌 [My Curator MCP Guide](mcp-user-guide.md) | Connect the wiki to Claude Desktop / VS Code / LM Studio for frontier-model research |
| 🧹 [AI Health Guide](ai-health.md) | Phase 1 / 2 / 3 details: broken-link rescue, rescue of pages nothing links to, semantic duplicate detection — what data leaves your computer and what each call costs |
| 🧠 [Working state](working-state.md) | Carrying build context between sessions, agents, models and computers — the full reference behind [§13b](#13b-working-state--carrying-context-between-sessions) |
| 🩺 [System Check](system-check.md) | Settings → General → System check — confirm the app setup is correct + an optional AI system check |
| 🔁 [Backup Guide](sync.md) | The full GitHub back up workflow — including team-shared brains and conflict recovery |
| 📁 [Domains](domains.md) | The full reference — managing domains, the CLAUDE.md schema, how domains relate to each other (siloed by default), custom templates for specialised topics |
| 🔄 [Model Lifecycle](model-lifecycle.md) | What happens when a provider retires a model — fallback chain explained, plus the full measured catalogue behind [§16b](#16b-choosing-your-ai-model) |
| 🍎 [The Mac app](mac-app.md) | Installing, launching and running the packaged macOS application, including the optional menu bar icon |
| 📊 [Menu bar widget: the design pass](roadmap-menubar-widget.md#0a-status--what-shipped-what-deviated-what-is-still-a-plan) | The 2026 design pass of the earlier widget (superseded in v4.19.0; for developers) |
| 🧭 [Mac app decisions](desktop-app-decisions.md) | Every decision behind the Mac app, with its reasoning and whether code exists for it yet |
| 🛠 [API Reference](api-reference.md) | REST API endpoints (for developers) |
| 🏗 [Architecture](architecture.md) | System design (for developers) |
| ⚙ [Adding Pipeline](ingestion-pipeline.md) | The deep dive on the most critical code path — every safeguard, every failure mode, the quality contract, Mermaid diagrams (for developers) |
