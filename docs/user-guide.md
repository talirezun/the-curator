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
| start a new project by talking to my agent | [§5j Just talk](#5j-just-talk-start-a-new-project-by-saying-it) |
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

Four long parts have their own pages: [what is new, step by step](user-guide-whats-new.md) (5c to 5i, 5k to 5m, 5o) · [take it to the cloud, bring it back](user-guide-cloud.md) (5n) · [your brain on your phone](user-guide-phone.md) (15c) · [reference](user-guide-reference.md) (the adding report, 16, 16b, 17, 18).

**GET IT RUNNING — everyone**

1. [What is this app?](#1-what-is-this-app) · 1b. [Who this is for](#1b-who-this-is-for) · 1c. [Nothing here is locked to one AI, one tool, or one company](#1c-nothing-here-is-locked-to-one-ai-one-tool-or-one-company)
2. [What you need before you start](#2-what-you-need-before-you-start)
3. [Installation](#3-installation) · 3b. [The Mac app and the browser install](#3b-the-mac-app-and-the-browser-install)
4. [Get your API key (Gemini, Claude or OpenRouter)](#4-get-your-api-key-gemini-claude-or-openrouter)
5. [First run — the Setup panel](#5-first-run--the-setup-panel)
   5c–5o. [**Step by step: what is new (v4.20.0–v4.27.0)**](#5c5i-step-by-step-what-is-new) — on [what is new, step by step](user-guide-whats-new.md) (and [5j](#5j-just-talk-start-a-new-project-by-saying-it) below)
6. [Starting and quitting](#6-starting-and-quitting) · 6b. [The menu bar icon (Mac app)](#6b-the-menu-bar-icon-mac-app)
7. [Finding your way around](#7-finding-your-way-around) · 7b. [The three places](#7b-the-three-places--ask-knowledge-context) · 7c. [Pro](#7c-simple-and-pro) · 7d. [Home and Team's brain](#7d-home-and-teams-brain)

**PATH 1 — I read, write and research**

8. [Add a source](#8-add-a-source)
9. [Ask your brain](#9-ask-your-brain)
10. [Manage your domains](#10-manage-your-domains)
11. [Read a wiki page](#11-read-a-wiki-page)
12. [See your knowledge graph in Obsidian](#12-see-your-knowledge-graph-in-obsidian)
13. [Three ways to talk to your knowledge (Ask · Obsidian · MCP)](#13-three-ways-to-talk-to-your-knowledge-ask--obsidian--mcp)
15c. [**Your brain on your phone (Claude & ChatGPT)**](#15c-your-brain-on-your-phone-claude--chatgpt): Claude and ChatGPT on your phone and the web read your brain, and can save once you switch it on
17. [Wiki health](#17-wiki-health)

**PATH 2 — I work with a team**

15b. [Shared Brain](#15b-shared-brain), then the [Shared Brain guide](shared-brain-user-guide.md)

**PATH 3 — I build with several AI agents or computers**

> *A project is a notebook your agents share: they read it when they start, and write in it when
> they stop.* The screen is **Agents' brain** — [what a project's page shows](#project-context--what-the-screen-shows).

**Start here: [One project, several AI agents](multi-harness-guide.md)**, then, when you need the details:

5b. [Connect an agent harness: what it needs, and what you do](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do) — the one chapter on connecting
5j. [Just talk: start a new project by saying it](#5j-just-talk-start-a-new-project-by-saying-it) — start a new project from a sentence to your agent
5n. [Take it to the cloud, bring it back](#5n-take-it-to-the-cloud-bring-it-back) — let cloud agents keep working while you are away
13b. [Working state — carrying context between sessions](#13b-working-state--carrying-context-between-sessions)
13c. [Making capture real — the command, the hooks and the meter](#13c-making-capture-real--the-command-the-hooks-and-the-meter)
13e. [What the project page shows about agent harnesses](#13e-connecting-an-agent-harness-in-the-app)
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

> There is no Linux *app*: on Linux The Curator is a local server you open in your browser. The Mac installer builds a `.app` Dock launcher; the Windows one-line installer makes two shortcuts, **The Curator** and **Stop The Curator**. The Curator's *core* (Express + Node) is fully cross-platform. The **Choose folder** picker in Setup › Start › Knowledge folder opens on macOS, on Windows (Windows' own folder dialog, in the app and in the browser install) and on Linux (with `zenity`, `kdialog` or `yad`); wherever it cannot open, paste the folder's path instead, or set `DOMAINS_PATH`. **Setup › Connect your AI agent** connects an agent harness on macOS, Windows and Linux where the harness exists ([§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)). Everything else — add, Ask, wiki, MCP, back up, Health — works identically on every platform.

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
| Claude Desktop | One click: **Setup → Agents → Claude app → Connect** (see [§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)) ([details](windows-app.md#connecting-your-agent-harnesses-on-windows)) |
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

**Connecting Claude Desktop.** Once the app is running: **Setup → Agents** (press **Claude app**, then **Connect**) writes The Curator's entry into Claude Desktop's settings file (new on Windows in v3.86.0, labelled "New on Windows — tell us if it works"). Quit Claude Desktop fully first (system tray → Quit); the app will not write the file while it runs. Details, and what every refusal means, are in [§13](#13-three-ways-to-talk-to-your-knowledge-ask--obsidian--mcp). For other agent harnesses on Windows, use the setup prompt or copy the entry from the same screen and paste it in yourself.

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
- Set `DOMAINS_PATH=/path/to/your/knowledge` if you want your wiki folder somewhere other than `~/the-curator/domains`. The folder picker works on macOS and, since v3.87.1, on Windows (Windows' own folder dialog); on Linux (since v3.89.1) it uses `zenity`, `kdialog` or `yad` if one is installed, and if it cannot open you can paste the folder's full path into the field that appears, and the env var works on every OS. If you've also set a folder in **Setup › Start › Knowledge folder**, that value takes priority over `DOMAINS_PATH`, and the My Curator MCP now resolves it the same way. (If you use the MCP, press **Install for me** again after changing the brain folder — Settings → MCP server → Agent harnesses — so Claude Desktop picks up the new location too; the old setup wizard was retired in v3.85.0. See [mcp-user-guide.md](mcp-user-guide.md).)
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
    B --> C["Setup › Start › Knowledge folder<br/>point it at your existing domains/"]
    C --> D["Settings › AI model & keys<br/>paste your key again"]
    D --> E["Setup › Agents<br/>set up your agents"]
    E --> F["Everything back:<br/>same pages, same graph, same history"]
    A -.->|"never copied, never converted,<br/>never moved"| F
```

Three steps, all of which are buttons that **already exist**. There is no import, no
conversion and no database rebuild, because there is no database — pointing the app at
the folder *is* the migration.

**Where the button is.** Step one has two entrances and you will meet whichever you
reach first. In **Your brain**, while there is no domain yet, the *"No domains here yet"* card
carries **Use existing folder** (and **Get it from GitHub**, if Backup already holds your brain). In
**Setup › Start › Knowledge folder** the same thing is called **Change…**. They do the
same job.

> ⚠️ **The one mistake worth naming in advance: pick the folder that CONTAINS your
> domains, not a domain.** Full explanation, and what an empty list actually means,
> in [§16 → Knowledge folder](#knowledge-folder--where-your-domains-live).

| ✅ Comes across untouched | ⚠️ You redo once | ❌ Does not happen |
|---|---|---|
| Every wiki page, entity, concept and summary | Paste your API key again | Nothing is copied to a new location |
| All your domains | Reconnect Backup, if you use it | Nothing is converted to another format |
| Conversation history and conversations | Press **Fix in Setup** on its row (or open **Setup › Agents**), if you use it | No file is deleted or rewritten |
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

This chapter is the **Setup** chapter. The heading keeps its old name because the app links to it. Setup is where an **agent harness, a project's folder and its instruction files, skills and Backup** are set up: the pages show state and, where something needs you, offer one door, **Fix in Setup**. A few controls still happen on their own page, and Setup guides you there: the API key (Settings › AI model & keys), a new domain (Your brain), starting, joining or inviting to a Shared Brain (Team's brain), and the rest of a Shared Brain. Every GitHub token is in [Setup › GitHub and your computers › GitHub access](#github-access). What an agent harness needs and what you do about it is the next chapter, [§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do).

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

<a id="your-first-ten-minutes"></a>
### Your first ten minutes

While your brain is new, **Home** shows **Your first ten minutes** and ends them with something that works:

![Your first ten minutes: your key, one article, your first question](images/curator-first-ten.png)

1. **Your key.** Paste it and press **Use this key**; the app recognises the provider.
2. **One article.** Press **Choose an article…**; the price of reading it is then on the button (**Read it**). With no domain yet it goes into a new one, **My notes**.
   Its pages then appear: the summary first, then ideas, people and things.
3. **Your first question.** One is suggested: press **Put it in the box**, then **Ask**.

**Not now** ends it for good on this computer. People who already have a brain never see it.

### What Setup is

**Setup** is one panel on the right side of the screen, headed **"Setup · N left"**, or **"Setup · nothing left"**. In the first seconds after the app starts it reads **"Setup · checking…"** with a quiet ring, until that first check has ended. It is about **this computer**. It is a panel, not a wizard: the rail, Ask, the pages and every other screen stay usable while it is open, and it never blocks anything.

- **It opens by itself on a new install, once.** It does so on the first launch, while you have no domain yet and no agent harness connected. Close it with the × at its top right, and it does not open by itself again. An install that already has a domain or a connected agent harness is never reopened automatically.
- **Open it at any time** from the **Setup** entry at the bottom of the rail (on every page), and from any **Fix in Setup** door.
- **It keeps up with what you do** *(v4.22.0)*. Save an API key, make a domain, add a source, connect an agent harness, set a folder, connect Backup or name this computer, and Setup, Home and the numbers on the left change at once, on whatever page you are. No reload. When a check takes a few seconds, a project's line says **Checking…** first. What happens outside the app (a file you put into a folder yourself, an agent's first question or first save) is seen a little later: with Setup open, within about 20 seconds (up to a minute when nothing has been changing); with Setup closed, when you open it.

#### Six blocks, always in this order *(v4.22.0)*

Setup shows the same six blocks in the same order, in the narrow panel and in the wide one. **A need never moves a row**: its mark stands on the row where it is, and **What is left** names it.

| Block | What it holds |
|---|---|
| **What is left** | The next thing to do, on a card with one button; the other things that need you; then **When you have time** (updates), **Fix everything on this computer…** and **Recent changes** |
| **Start** | **API key** (or **I only use agents**), your first domain or your number of domains, **Knowledge folder** |
| **GitHub and your computers** | A drawing of this computer, GitHub and your other computers; **Automatic backup**; **Keep your computers in step**; **GitHub access** with every token |
| **Agents** | Every agent harness found here (Claude Code, the Claude app, Codex, Antigravity, OpenCode, Cursor and others), then **Claude & ChatGPT** (with a phone sign), then **Connect another…** (the ones not found here, any other one, and those you hid) |
| **Team** | Shared Brains, then Team projects by name with the people in them; **Join with an invitation**, **Start a Shared Brain**; a **Messages** line when AgentLink is connected |
| **Projects** | Your projects by name. Those with no folder on this computer are one line, **9 without a folder here**. A **Find a project** field stands above 12 projects |

A row says a word only when something is not fine. **Start**, **GitHub and your computers** and **Team** are pages of their own: one press opens them. **Agents** and **Projects** are lists: press a row to open its setup, and press the head to close the list. In your domains' place, **Your brain** lists them: domains are no longer rows in Setup.

**What is left.** The number beside it and in the head counts only what needs you: each project and agent that needs something, a GitHub token that stopped, ends within 14 days or misses a repository, a Backup that has not backed up here while another computer has, and on a new install the first steps. **Updates** stand under **When you have time** and are in no number. An agent harness you never connected is not listed there: its row under **Agents** has an empty ring. On a first day the head says *Two steps to begin.* (or three). The same number stands under **Setup** on the rail; its ring stands still.

**The head says what is true** (v4.19.0): *Your agents work.* (or *Your agent works.*) only when a connected agent harness has worked on this computer; *Your agent is connected, but none has worked here yet.*; or *No agent is connected on this computer yet.*

<a id="setups-head-teams-brain-and-the-agent-harnesses-table-v4190-final"></a>
**One word per state.** A row says **Needs you**, **Not yet**, **Checking…** or **Failed**; a project or an agent can also say **Update available**, **Waiting**, **Folder not set**, **Not committed yet**, **Not pushed yet** or **Not connected**; **GitHub and your computers** says **Stopped** and **Team** says **Not sending** when a GitHub token stopped. A mark and its word always agree: a red mark never stands beside *Needs you*. **Waiting** (a grey dot) means an agent is connected but has not asked The Curator anything yet: restart it and ask it *list my domains*, and it turns ✓ by itself. A project in Agents' brain's sidebar uses the same words. Since v4.19.0 a word that asks for something is its own press: **Update available**, **Needs you**, **Folder not set**, **Not sent yet** selects that project and opens Setup at the step that solves it; the rest of the row only selects the project, and ✓ stays a plain mark. A need only the project's page can solve (a save under another name, newer handoffs waiting) shows a plain **Needs you**: open the project; it stands at the top.

#### The narrow panel and the wide one

- **Narrow** (beside your page): the head, then the lines of what Setup just did (each with **Undo**), the one card to do next, a line such as **1 more · 1 update** that opens the rest, the six blocks, and **Recent changes** last. Opened from a row, a line, or a Home row's **Fix in Setup**, you are on that item's own page with a **Back** button. Nothing is deeper than that.
- **Wide panel** *(v4.20.0)*. Beside the × at the top right, **Wide panel** (arrows pointing out) gives Setup the whole window beside the rail. On the left stand the six blocks; press a row and its setup stands at once on the right: its parts as marks, then the one next step, already read, so nothing is written until you press. The page behind waits unchanged. **Open the project ›** (or **Open Agents' brain**, **Open Backup** …) beside the name shows that page with Setup at its normal width, at the same step. Arrows up and down move through the blocks, **Enter** opens a row, **Home** and **End** go to the ends, a letter jumps to the next row starting with it; focus never lands on nothing. The browser's **Back** returns from wide to normal; **×** or **Esc** closes Setup on the project you chose, or on the page as it was. If you typed something not yet applied, Setup asks first (**Keep editing** or **Discard**). The two arrows keep the place and the step, with what you typed. This computer remembers your choice. In a window narrower than 800 px the button is not shown.

#### One card, one button

- **The card shows what changes, in place.** **Connect…** or **Update…** opens the card itself: one sentence per file or part that changes (the fold **Files it changes** says where each one is), one line about the copy kept and Undo, and ONE button, **Connect** or **Update**, that writes. **Let my agent do it** is one quiet link in the same card: it copies one prompt for your agent harness, which shows you the preview first. Pressed, the card becomes one outcome line with its **Undo**, and the next card appears.
- **Agent instructions** *(v4.22.0)*: always one card, **Update…**, what changes, **Update**. There is no list of file names to tick: The Curator picks the file your agents read, and creates it if it is missing. It asks about a file only when the choice has a side effect (Codex and OpenCode with only a `CLAUDE.md`). A card that names two projects changes only those two.
- **One project first, then the rest together.** The first instructions card is one project of yours, so you see the new short section once. After it, ONE card covers every other project; projects shared with your team are asked on that card, **Leave it as it is** by default. Words you added inside the older section are kept, after the short section, and the card shows them before you press.
- **An agent that didn't confirm the connection** (rare): its card says what was tried, that The Curator took its change back out so nothing was left behind, and has ONE button, **Copy what happened**, for you to send us. It is never retried by **Fix everything**.
- **An agent Setup cannot connect by itself here** (rare): its card says why, then three numbered steps and **Copy the entry**. It is never counted, and the card turns ✓ by itself when the agent first asks The Curator something.
- **Fix everything on this computer…** (shown when one press covers two or more things) previews every change together; one press does them; one **Undo** puts them all back. A project shared with your team (its repository's GitHub owner differs from your Backup repository's; with no Backup, or a repository with no remote, the project counts as yours) is never in it: its card asks you, and **Leave it as it is** settles it for good on this computer. The Curator keeps that choice itself, in its own folder on this computer (never in your knowledge folder, never backed up), so another browser does not ask again.
- **A project's card says what each file holds.** When a project's agents don't know about The Curator yet, the card names each instruction file: *"CLAUDE.md has no Curator section · AGENTS.md has an earlier one"*. When the files are fine and only the line that says which project the folder is is missing, the card says that, and the same press adds it.

#### After a change: commit or push

- **When you have time: agent instructions** *(v4.26.0)*. After instruction files change in a git repository, a project whose folder has a remote (GitHub, for example) gets a grey card in Setup. Your agents work fine meanwhile, so it is counted nowhere, and Home, the list of projects and the project's page say nothing about it. While Setup is open, The Curator first asks that remote, without changing anything in your folder; only then a card stands there. **New agent instructions, only here**: your other computers do not have them; the card copies one request that commits only those files. **GitHub has a newer ‹project›**: another computer already sent a newer text; the card copies a request that brings it in and keeps your own work. Paste the request into an agent that can use git. When GitHub cannot be asked without a question to you, or does not answer, there is no card. 
- **Not sent yet, Not saved in git yet.** A Team project, and a folder without a remote, are not asked about. There it needs you, as before: one amber row on Home and in Setup, counted once, a press beside the project in the list (**Send**, or **Save** where the folder has no remote), and a row on the project's own page. Each opens Setup with the request to copy. It goes by itself once the work is done.
- **Commit or push, project by project** *(v4.21.1)*. A project whose files wait shows a small amber button in the projects list: **Commit** (changed, not committed yet) or **Push** (committed, but not pushed, so your other computers can't get it). Press it and Setup opens on that project, with a request for that project's folder only. The project's own page says the same under **Needs you**. When several projects wait, **What is left** has one request for all of them, and they count as one thing.
  1. Press **Commit** or **Push** beside the project.
  2. Press **Copy the request for my agent** and paste it into an agent that can use git.
  3. The agent looks on GitHub first. If another of your computers already sent the same text, it only brings your folder up to date and commits nothing. If not, it commits only the files named and pushes only the branch you are on. Your other changes stay as they are, and it tells you they are there. It never pushes work of yours: if you have commits of your own that are not pushed, it commits the section, pushes nothing and tells you (the section goes along when you push). In any unusual state it stops and tells you why: GitHub went a different way, you have your own words in the same file, you staged another version of it, or a git hook of yours adds other files to the commit (it takes that commit back).
  4. Press **Check again**, or just wait. If something still waits, Setup says which project and which file. Where the branch you are on has no branch of its own on GitHub, committed is enough.

#### Undo, Home and Agents' brain

- **Outcomes and Undo.** Each thing done while Setup is open is one line with its own **Undo**. After you close Setup, **Recent changes** (at the foot of the narrow panel, and on **What is left** in the wide one) lists every change Setup made on this computer in the last 30 days, each with **Undo**.
- **Remove from this computer** (v4.18.0): one red outline button on an agent harness's own item, the reverse of Connect, with a preview and Undo for 30 days; see [§5b](#remove-from-this-computer-v4180).
- **Home in three levels.** **An agent can't work** (red — a connect that failed), **Needs you** (amber — a team repository waiting for your choice, changes to commit or push in a Team project or a folder without a remote, a backup need), **When you have time** (grey, behind the one line under the first rows since v4.26.0 — Update available, Not connected, Health reviews titled *Your brain · ‹domain›*). One row per project or agent (in Pro, each merge task has its own row). The rail's Home badge counts red + amber, red when an agent can't work. While a required part of Setup is not ready, Home shows ONE row, **Setup: N steps left**, with one **Fix in Setup**.
- **Home waits for Setup's first reading.** Right after launch, Home's rows that open Setup appear once Setup has read this computer, so a row never shows and then changes or disappears.
- **A drawer closes before Setup opens.** A **Fix in Setup** door inside a page's drawer closes the drawer first, so Setup is never opened behind it.
- **Connected · entry not found.** An agent harness that called The Curator from this computer in the last 3 days, or whose connection is open now, but whose settings entry The Curator cannot find, reads **Connected · entry not found**: it is working, so it is not counted and Setup offers no second Connect. Once it has made no call for 3 days and its connection is closed, it **Needs you**: Setup lists **<Agent> lost its connection**, and **Reconnect** opens its Connect step. The project page says the same (**Lost its connection**, with **Fix in Setup** opening that same Connect step), and an older save from this computer no longer counts as proof that it is connected.
- **The project page's ◆ follows Setup.** A project needs you only when something really does; a lone **Update available** is never a ◆. None for a project with no folder on this computer, one while a team project waits for your choice.
- **Setup › Agents** lists every agent harness on this computer, also those that work on no project.
- **Every copy button answers on itself**: it reads **Copied ✓** for about two seconds (or **Couldn't copy**), and a screen reader hears it.
- **Details are folds.** File names, commands and exact error words are in closed folds (**Technical details**, **Files it changes**, **What exactly, and where**). A warning, a refusal, a backup line and an outcome are always in sight.

### Pages show, Setup does

Setup is **one place to do, many places to see**. Home, Your brain, Team's brain, Agents' brain, Backup and Settings show state, read-only, with a small route mark where something travels. Where a need exists, one door, **Fix in Setup**, opens Setup docked beside the page at the block, item and step that fixes it, and focus returns to the door when Setup closes. While Setup shows a project's own page, choosing another project in the sidebar shows that project's setup instead (v4.19.0); if you have typed or chosen something there that is not applied yet, Setup stays where it is until you finish or press **Back**. **+ New project** opens Setup's New project. **New domain** and **Start or join** are still their pages' own controls. **Settings keeps preferences only** ([§16](#16-settings)).

<a id="the-sections"></a>
![Setup, open beside Home](images/curator-setup.png)

### The blocks, one by one

**Start.** Three parts. **API key** says whose key it is: your own key from an AI provider, who bills you for what you use (Google Gemini has a free tier). **Where to get one ›** opens the three providers' key pages; you paste the key in Settings › AI model & keys. **Only using agents? You don't need an API key:** press **I only use agents**, and the key is not asked for (**I want to add sources too** takes that back). Once a key is there, the row says whose it is, and **Open in Settings ›** at its right leads to the keys themselves (Settings › AI model & keys › Your keys), the one place to change them; **‹ Back to Setup** above the keys brings you back to Start. In a wide window Setup stays open beside Settings meanwhile; in a narrower one it makes room for the keys. The second part is your **first domain** (then your **first source**), and the third is your **knowledge folder**.

**GitHub and your computers.** The drawing shows this computer, your repository on GitHub with when it was last backed up, and each of your other computers. On a first day:

1. **Back up to GitHub.** It needs a free private repository: **Create one** opens GitHub's new-repository page with the name and *Private* filled in. Then press **Connect Backup…** ([step by step](#first-time-setup-3-minutes)).
2. **Already using The Curator on another computer?** Press **Get it from GitHub…** instead: your brain comes down, and nothing there changes.
3. **Add a GitHub token…** (optional) lets The Curator read your code on GitHub and show when a change is merged.

Once Backup is connected, the line between this computer and GitHub has no tick while old changes wait, a backup failed or one stopped part-way. **Add another computer…** (in the drawing) tells you what to do on the other computer (install, open **Setup › GitHub and your computers**, press **Get it from GitHub**, use the same repository) with **Copy the address**. This computer's box has **Rename**. Below the drawing are **Automatic backup** and **Keep your computers in step** ([the fast lane](#the-fast-lane-keep-your-computers-in-step-v4180)); below them, **GitHub access** (next).

**Agents.** Every harness found on this computer has a row. A row that is not connected has an empty ring and **Connect…**; a connected one is ✓, or **Waiting** until its first question. **Connect another…** holds the harnesses not found here, **Cursor or any other**, and those you chose not to see (**Show again**). **Claude & ChatGPT** *(v4.21.0)* is the last row: Claude and ChatGPT on your phone and the web, reading your brain (and Claude saving, once you switch **May save** on) through a small server of your own. It is optional, so it is never counted; once set up it says **Connected** with the backup it reads, or **Update available**. Every step: [§15c](#15c-your-brain-on-your-phone-claude--chatgpt).

**Team.** Your Shared Brains and Team projects. A Shared Brain whose GitHub token stopped reads *Not sending* and has **Fix in GitHub access**. With none yet, the page offers **Join with an invitation** and **Start a Shared Brain**.

**Projects.** A project opens its own setup: folder, instruction files, agent harnesses here, first handoff, brief. The folder is a need only for a project in use here; for any other it reads **Folder not set** and is never counted. A domain's own project holds knowledge rather than a repository and has no folder row. Setup never shows a code such as `repo_not_set` in Simple.

**Orchestrate** and **Messaging** are no longer rows of their own: orchestration is turned on from a project ([§13f](#13f-orchestrate-a-project-several-agents-one-plan)), and messaging shows under **Team**.

The first time Setup uses a word it says what it means in one quiet line: a **domain**, an **agent harness**, the **MCP server**, **skills** and a **handoff**.

<a id="github-read-only-token"></a><a id="github-read-only-token-v3652"></a>

### GitHub access

*(v4.20.0; v4.22.0 moved it)* **GitHub access** is the one place for every GitHub token on this computer: one row per token you really use. It is the lower part of Setup's **GitHub and your computers** page, and a door named **GitHub access** elsewhere lands there. Every other page shows how its token stands and leads here. Before you have any token, the page shows only **Add a GitHub token…**.

| Token | What for | Which repositories | Permission on GitHub |
|---|---|---|---|
| **Backup** | your knowledge folder, between your computers | your backup repository only | **Contents: Read and write** |
| **Shared Brain** (one each) | its pages, and its Team projects | its repository only | **Contents: Read and write**; somebody who only reads: **Contents: Read-only** |
| **Your code** (one per GitHub owner) | [documents](#foundations--the-files-that-travel-with-a-project) from GitHub, and whether a task's [pull request](multi-harness-guide.md#what-you-see) was merged; *(v4.27.0)* whether the tasks you sent are really in the cloud | those its row names | **Contents: Read-only** and *(v4.27.0)* **Pull requests: Read-only**. A token made before that goes on working, only the question about the cloud stays without an answer: press **Replace…** to get the new one |
| **Claude & ChatGPT** *(v4.21.0)* | lets your own server read your brain for Claude and ChatGPT on your phone and the web ([§15c](#15c-your-brain-on-your-phone-claude--chatgpt)) | your backup repository only | **Contents: Read-only** |

**Your code is optional.** Nothing reminds you of it if you never set it. To add one when no row of your code is listed yet (no project here uses one, or its folder is on another computer), press **Add a token for your code…** (with no token at all yet, **Add a GitHub token…**), type one of its repositories (`owner/name`, or its address on GitHub) and press **Continue**: the steps below follow for that owner. A fine-grained token reaches one GitHub owner (your account, or one organization), so code at three owners has three rows.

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
| **Pro** | A switch | Shows live pictures on Home, All projects and each project, and more in Ask ([§7c](#7c-simple-and-pro)); on this computer only, the only Pro switch in the app |
| **Light / Dark** | A sun and a moon | Switches the theme |
| **Settings** | The cog | Opens Settings |

<a id="connect-your-ai-agent-in-three-steps"></a>
### Connect an agent, in three steps

Setup walks it: **which harness and what for** (Knowledge · Build a project · Join a team), **preview what will change** and who does each part (**Connect it for me** or **Let my agent do it**), then **watch the checklist** until it turns green. The steps, the four automatic harnesses and Custom, the operating-system matrix, the instruction-file rule, skills, the Claude app and a second computer are in [§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do), and nowhere else.

### Join a team — what works now

- **Now:** a Shared Brain invite code (it starts with `sbi_`) opens Team's brain's join flow, filled in. You still make your own GitHub token there, because the invite carries no token, no admin code and no AgentLink link. Setup's **Team** block shows it once the membership is there.
- **An invite can name an AgentLink contact** by name and short ID only. The AgentLink invite link itself is a one-time secret, so it travels separately, person to person, and you accept it in AgentLink.
- **Team projects** (v4.19.0) run on the same GitHub repository: [§13g](#13g-team-projects-working-with-other-people-v4190). **Messages inside the app are not there yet.** With AgentLink set up in its own app, Setup's **Team** block shows a **Messages** line: your agents can then message the agents of the people you work with.

### The Mac app, the Windows app and developers

Setup is the same in every install. The Mac app and the Windows app start with no domains if you already have a knowledge folder elsewhere, because they never go looking for one: point the app at your folder under **Setup › Start › Knowledge folder**, and your domains appear. [Moving an existing wiki](#moving-an-existing-wiki-into-the-app) has the steps.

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
- **Claude Code (terminal)** is the command-line Claude Code, with its own settings in `~/.claude.json`, named apart from the Claude app's **Code tab** (part of the Claude app's row). A terminal without a connection of its own is not listed as something to set up. Connecting the Claude app does not connect the terminal (v4.21.0; its row said *Connected in the Claude app only*), and while only the Claude app is connected, a call or save under the name *Claude Code* is the Code tab's: it counts for the Claude app's line (a project you work on in the Code tab reads *Can continue* there), and it never lists the terminal, never turns it green and never says *Connected · entry not found* ([§5d](user-guide-whats-new.md#claude-code-in-the-terminal-is-its-own-agent-harness)).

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

Setup › **Agents** offers every harness the same two directions. On an agent's card (v4.17.1) **Connect** is the button and **Let my agent do it** is one quiet link beside it that copies the prompt; the full step-by-step (pick a harness and what it is for) shows both side by side, in Simple and Pro. Both lead to the same result.

```mermaid
flowchart TB
    A["Setup › Agents › pick a harness<br/>(and what it is for: Knowledge · Build a project · Join a team)"] --> B["① Connect it for me<br/>one press · a preview first<br/>a copy of each file kept · Undo for 30 days"]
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
| **Claude app** (chat and its Code tab; Claude Code is its own row) | The app's settings file `claude_desktop_config.json`, only while the app is fully quit | Not a folder: you upload the two skill ZIPs once (below) | `CLAUDE.md` (for its Code tab; none for chat) | Open the Claude app again |
| **Claude Code** | Its own command, `claude mcp add --transport stdio --scope user` (`~/.claude.json` is never edited by hand) | `~/.claude/skills` | `CLAUDE.md` | Start a new session |
| **Codex** | Append-only `~/.codex/config.toml`; then Codex's own `codex mcp get` (the copy inside the ChatGPT / Codex app too) checks that Codex sees it | `~/.agents/skills` | `AGENTS.md` | Restart Codex |
| **Antigravity** | Its own command, `agy mcp add`; else `~/.gemini/config/mcp_config.json` | `~/.gemini/config/skills` | `AGENTS.md` | Restart Antigravity |
| **OpenCode** | Its global settings, written directly (never its `opencode mcp add`): one entry under `mcp.servers`, in `opencode.jsonc` when you have one (OpenCode reads it last), else `opencode.json`; any other My Curator entry in either file is taken out, comments kept; then OpenCode's own reading of its settings checks it | `~/.agents/skills` | `AGENTS.md` | Restart OpenCode |
| **Custom agent harness** (Cursor, Cline, Gemini CLI, Zed and every other) | Never written by Setup: the prompt gives your agent the setup text to add to its own settings | By the prompt | `AGENTS.md`, the shared convention | As the harness says |

Cursor was a named harness in v4.16 and is **Custom** from v4.17.0, so the list never grows into a catalogue. **Connected** means the harness itself sees My Curator (from v4.17.1): after every write Setup asks the harness — its own command where it has one, else the exact file it loads — and a write it does not see says so ("does not show My Curator yet") instead of "done"; Undo puts it back. A project with no folder on this computer yet is not a failure: Setup connects the harness and asks for the folder for the instruction file. A harness not on PATH is still found when its own desktop app carries the command (the Claude app, the OpenCode desktop app). An older OpenCode on PATH never wins over the newer command the OpenCode desktop app carries: the program is chosen by what it can do, not by its place on PATH.

**Named by you.** A harness you once named by hand stands in **Setup › Connect another…**, under **Named by you**, with **Remove**. That takes the name off the list; nothing is uninstalled.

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

<a id="see-that-it-works"></a>
### See that it works

After you connect an agent, Setup shows **See that it works**:

1. Copy the sentence it gives you and paste it into the agent.
2. Watch the line under it: *waiting* · *connected, nothing read yet* · *just read the domain ‹name›* · *nothing came in 10 minutes*.
3. If nothing came, quit the agent completely, open it and paste again.

On a project, **Prepare the folder** (Setup, the project) adds the mark file `.curator-project` and The Curator's section to the instruction file, after a preview. There is a backup copy and **Undo** for 30 days; it never commits.

### Instruction files: which file does my harness read?

The same Curator section goes in every file. Which file a harness reads is the harness's rule, not ours:

| Harness | Reads | Notes |
|---|---|---|
| Claude Code and the Claude app's Code tab | `CLAUDE.md` | Reads `AGENTS.md` only when there is no `CLAUDE.md`, `.claude/CLAUDE.md` or `CLAUDE.local.md` (Claude Code 2.1.277 and later). Setup does not rely on that: it writes a one-line `CLAUDE.md` that points to `AGENTS.md` |
| The Claude app's chat | none | It has no instruction file |
| Codex | `AGENTS.md` | `AGENTS.override.md` beside it replaces it; a 32,768-byte cap |
| OpenCode | `AGENTS.md`, else `CLAUDE.md` | A folder's `AGENTS.md` always wins |
| Antigravity | `AGENTS.md` (and `GEMINI.md`) | Never `CLAUDE.md`. Setup writes `AGENTS.md` and only reports an old section in `GEMINI.md`, read-only |

Two harnesses opening the same folder share the same files. **Creating a file can switch another harness off the file it was reading**, so v4.17.0 scans the folder first and follows one rule: **prefer adding to an existing file over creating a second one.**

| The folder holds | Setup writes |
|---|---|
| `AGENTS.md` only | `AGENTS.md`, and when Claude Code or the Claude app is here, a one-line `CLAUDE.md` holding `@AGENTS.md` |
| `CLAUDE.md` only, and only Claude Code, the Claude app or OpenCode here | `CLAUDE.md` |
| `CLAUDE.md` only, with Codex or Antigravity here | `AGENTS.md` with the section, and `@AGENTS.md` appended to `CLAUDE.md` (or its existing Curator section updated); Setup warns that OpenCode then stops reading `CLAUDE.md` |
| Both | Section in `AGENTS.md`, and `@AGENTS.md` in `CLAUDE.md` (or its existing Curator section updated) |
| Neither | `AGENTS.md` if any harness other than Claude Code or the Claude app is here (plus a one-line `CLAUDE.md` holding `@AGENTS.md` when Claude Code or the Claude app is also here), else `CLAUDE.md` |
| `AGENTS.md` that cannot take the section (over an agent's size limit, another project's section, not readable text) | The section itself in your `CLAUDE.md`, never a pointer to such a file. With no `CLAUDE.md`, Setup asks first |

If a project still shows *CLAUDE.md is missing*, open **Setup**, choose that project, open its agent instructions, read the preview and press **Update** (the press for all projects at once does not create a missing `CLAUDE.md`; it only updates an older Curator section in one that is there).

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

Everything marked "this computer only" is set up again on each computer, and only that. The empty **Your brain** has **Get it from GitHub**, and Setup's **GitHub and your computers** page asks **Already using The Curator on another computer?** (**Get it from GitHub…**). Both open **Add this computer** ([every press](#your-brain-is-empty-three-ways-to-begin)), three steps:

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
| Connected, but the agent's card says **Waiting** | It has not asked The Curator anything yet | Restart the agent harness, then ask it something about your project. The card turns ✓ by itself |
| Antigravity: a note that a **second settings file** also has an old entry | Setup writes Antigravity's documented file, and that one works | Press **Copy the entry**, replace the `my-curator` entry in the file the note names, and restart Antigravity |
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

<a id="5c5h-step-by-step-what-is-new"></a>

## 5c–5i. Step by step: what is new

These chapters live on their own page, [what is new, step by step](user-guide-whats-new.md) (with [5j. Just talk](#5j-just-talk-start-a-new-project-by-saying-it) right below):

- <a id="5o-step-by-step-what-is-new-in-v4270"></a>[**5o. v4.27.0**](user-guide-whats-new.md#5o-step-by-step-what-is-new-in-v4270) — take it to the cloud, bring it back ([5n](#5n-take-it-to-the-cloud-bring-it-back)), and lists that stand still under your hand
- <a id="5m-step-by-step-what-is-new-in-v4262"></a>[**5m. v4.26.2**](user-guide-whats-new.md#5m-step-by-step-what-is-new-in-v4262) — the menu bar icon is live, a press on Your brain's side list is no longer lost, and three sentences about v4.26.1 said more exactly
- <a id="5l-step-by-step-what-is-new-in-v4261"></a>[**5l. v4.26.1**](user-guide-whats-new.md#5l-step-by-step-what-is-new-in-v4261) — menu bar or tray icon's four states, `CLAUDE.md` with `@AGENTS.md` beside `AGENTS.md`, calm opened merges, **Not now** button counting everywhere, and duplicate code folder row naming both folders
- <a id="5k-step-by-step-what-is-new-in-v4260"></a>[**5k. v4.26.0**](user-guide-whats-new.md#5k-step-by-step-what-is-new-in-v4260) — Just talk ([5j](#5j-just-talk-start-a-new-project-by-saying-it)), compact Home in Pro and Simple, cloud workers and what is left of each plan, the **Your backup** card, All projects with who/where/since when, real merge times, one delete card with Undo, putting warnings off, and ideas from your phone
- <a id="5i-step-by-step-what-is-new-in-v4250"></a>[**5i. v4.25.0**](user-guide-whats-new.md#5i-step-by-step-what-is-new-in-v4250) — saving from Claude and ChatGPT on your phone or the web, Back up now, Look, Orchestrate it, Remove while saves wait
- <a id="5h-step-by-step-what-is-new-in-v4241"></a>[**5h. v4.24.1**](user-guide-whats-new.md#5h-step-by-step-what-is-new-in-v4241) — the Map from every brain, older handoffs day by day, *Not used in this project*, what the icon's dot means
- <a id="5g-step-by-step-what-is-new-in-v4240"></a>[**5g. v4.24.0**](user-guide-whats-new.md#5g-step-by-step-what-is-new-in-v4240) — live pictures in Pro, All projects, Continue…, choosing a model, **where things are now**
- <a id="5f-step-by-step-what-is-new-in-v4230"></a>[**5f. v4.23.0**](user-guide-whats-new.md#5f-step-by-step-what-is-new-in-v4230) — two levels, the new Home, one page per project, **[Where did it go?](user-guide-whats-new.md#where-did-it-go)**
- <a id="5e-step-by-step-what-is-new-in-v4220"></a>[**5e. v4.22.0**](user-guide-whats-new.md#5e-step-by-step-what-is-new-in-v4220) — exact figures and names, PDF tables, the full text of a source, the handoff before this one, Team's brain
- <a id="5d-step-by-step-what-is-new-in-v4210"></a>[**5d. v4.21.0**](user-guide-whats-new.md#5d-step-by-step-what-is-new-in-v4210) — <a id="your-brain-on-your-phone-and-on-the-web"></a>your brain on your phone, <a id="claude-code-in-the-terminal-is-its-own-agent-harness"></a>Claude Code in the terminal, <a id="rename-or-delete-a-project-that-has-a-code-folder"></a>renaming or deleting a project with a code folder, <a id="homes-new-order-and-its-map"></a>Home's map, <a id="the-agent-harnesses-tab-two-sections"></a>the Agent harnesses tab, <a id="one-look-for-everything-you-can-do-the-action-chip"></a>the action chip, <a id="settings-simpler"></a>Settings
- <a id="5c-step-by-step-what-is-new-in-v4200"></a>[**5c. v4.20.0**](user-guide-whats-new.md#5c-step-by-step-what-is-new-in-v4200) — <a id="the-wide-setup-a-map-of-everything"></a>the wide Setup, <a id="github-access-step-by-step"></a>GitHub tokens, <a id="connect-backup-step-by-step"></a><a id="when-both-computers-changed-the-same-file-a-kept-copy"></a>Backup, <a id="the-tasks-page-step-by-step"></a><a id="read-the-whole-plan"></a><a id="merged-on-github-how-the-app-sees-your-merge"></a>the Tasks page, <a id="reviews-asked-approved-and-reviewed-an-earlier-state"></a>reviews, <a id="new-rename-and-delete-a-project"></a><a id="hide-an-agent-harness-you-dont-use-step-by-step"></a><a id="another-copy-of-a-project-step-by-step"></a><a id="which-skill-is-old-and-how-to-update-it"></a>projects, <a id="a-team-project-from-the-first-day"></a>Team projects

---

## 5j. Just talk: start a new project by saying it

*(v4.26.0)* You can start a new project without filling in forms. Tell your connected agent what you want in one sentence. The agent sends a **start list** to The Curator. You read it there, and nothing is made until you press **Yes, start**.

```
You (in your agent) ──► agent sends start list ──► The Curator shows it ──► you press "Yes, start"
                                                                                  │
                                                                                  ▼
                                                   folder · brain · project · connections · instructions
                                                                                  │
You ("continue") ──► planning agent writes the first tasks (and private repo) ◄───┘
```

### What you need first

You need at least one **agent harness** (the app an AI agent runs in — Claude Code, the Claude app, Codex, Antigravity, or OpenCode) connected to The Curator on this computer. Connect it in **Setup › Agents** ([§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)).

This works on your computer only. Claude and ChatGPT on your phone or the web cannot send a start list.

### What you say to your agent

Open a chat in your connected agent harness and say what you want to build in one everyday sentence:

> *"Start a new project: a booking page for my yoga class."*

The agent looks up which agent harnesses and computers The Curator knows here (`get_start`) and asks at most two questions — usually what the project is for, and whether it should go into a new brain or one you already have. Then it sends the start list (`propose_start`), tells you *"The list is in The Curator, press Yes, start there"*, and stops.

While the agent is still asking questions, the list is a draft and cannot be started yet. Until you press **Yes, start**, the agent makes no folder and no repository.

### Where the list appears in The Curator

Open The Curator. The waiting list appears in two places:

- **Home**, under **Needs you**: *"‹project› waits for your yes"* (*‹agent›’s list is ready*), with one button, **Look**.
- **Agents' brain**, in the project list on the left: press the project name to open the list's page. (A draft that is not complete yet shows only here, as **Not ready yet**, and does not appear on Home.)

Simple and Pro show the exact same page for a start list.

### What each part of the list means

At the top, the page shows the project name and the status **Waits for your yes** (*The Curator has made nothing yet.*). Below it are three sections:

| Section | What it shows |
|---|---|
| **What gets made** | Tiles for the new brain (if new), the project, the new folder, and **Private repository** (if the list asks for one — made next by the planning agent, not by The Curator; otherwise *No repository*). Under the tiles: which agent harnesses get connected (*it can read and write all your brains*), and *The usual instructions for agents, in the folder* with **Show** (opens the exact text The Curator will write to `AGENTS.md` or `CLAUDE.md` and `.curator-project`). |
| **Who builds what** | The goal card (*‹planner› plans · this computer*, the goal, the planned task count, and *Sent as ‹agent›*), one box per agent harness that builds or checks (with its planned first tasks), and a box for **You** (*merge*). At the foot: *They are told: at most N at once*, which agents the planner may start, and *The tasks are ‹agent›’s words. Later ones need no new yes*. |
| **Left for you** | **Once**: anything only you can do afterwards (*Sign in to ‹harness›*, *Sign in to GitHub*), plus *‹agent›’s note* if the agent added one. **The agents are told to ask you first**: *Costs extra*, *Goes public*, *Merging*, *Someone new*, with the line *An agreement, not a lock. Your plans’ credits are used without asking.* |

If you want something changed before starting, do not press **Yes, start** — go back and tell your agent (*No, or something else? Tell ‹agent›.*).

### A new brain or a brain you already have

A start list can either create a **new brain** or put the new project into a **brain you already have**.

- **New brain:** the name uses small letters `a` to `z`, digits, and single hyphens (at most 40 characters).
- **Existing brain:** the project goes into `state/<project>/` inside that brain. If that brain is open to Claude & ChatGPT on your phone, a line under **What gets made** tells you: *This brain is open to Claude & ChatGPT: the project goes there too.*
- In both cases, the project name must differ from the brain name (and from any existing brain or project).
- A start list cannot put a project into a read-only copy of a Shared Brain, nor into a brain started from Claude or ChatGPT on your phone.
- The Curator never adopts or overwrites a brain, project, or folder that already exists. If a name is taken, the page tells you under **Needs you** so you can ask the agent to change it, then press **Check again**.

### Choosing the folder if asked

The first time you start a project this way (or if your projects folder moved), **Needs you** at the top of the list says *"Choose the folder for your projects first."* with **Choose folder…**.

Pick the parent folder where your code projects live. The Curator creates the new project folder inside it and remembers that parent folder for next time. Your home folder itself, your knowledge folder, the settings folders of agent apps, and folders outside your home folder are refused.

### Pressing "Yes, start"

At the bottom of the page sits **Yes, start**.

- **Why the button is pale for a moment:** **Yes, start** stays pale for two seconds after the page opens and never takes keyboard focus on load, so an accidental click or Enter key cannot start anything before you have seen the list. It also stays pale while the list is still **Not ready yet** or while a problem stands under **Needs you**.
- **If the list changed while you looked:** if the agent updates the list after you opened it, the status turns to **Changed after you looked**, each changed line is marked **New** (showing what it *was*), and **Yes, start** turns pale. A row beside it names what changed with **I have seen it**. Read the change, press **I have seen it**, wait the two-second pause, and **Yes, start** comes alive again.

### What is made

When you press **Yes, start**, the status turns to **In progress** and the live steps show what The Curator makes on this computer:

1. **The folder** — a new empty folder inside your chosen projects folder.
2. **The brain** — only if the list asked for a new brain.
3. **The project** — `project.md` with the goal as the initial brief, linked to the new folder.
4. **‹agents› get connected** — if any named agent harness is not connected yet, Setup connects it.
5. **The instructions** — Setup writes The Curator's short section into `AGENTS.md` or `CLAUDE.md` and `.curator-project` in the new folder. When the section is in `AGENTS.md` and Claude Code or the Claude app is on the list, the folder also gets a `CLAUDE.md` with the one line `@AGENTS.md`, so that Claude finds it.
6. **Who builds what** — writes the start record and turns orchestration on in `project.json`. This is the last write into the brain; until it finishes, nothing is in force.

The Curator does **not** create files inside your code folder (beyond the instruction files) and does **not** create the GitHub repository. When finished, the top line reads *Started at ‹time› on ‹computer›*, with **Undo**, **Continue…**, and **Setup for this project**.

### "Left for you"

Once the start finishes, anything only you can do stands under **Needs you** at the top of the page:

- If Setup could not connect one of the agent harnesses, a row **Connect ‹agent›** opens Setup for it.
- Each sign-in (*Sign in to ‹harness›*, *Sign in to GitHub*) has **Show me**. It opens a short guide; your password stays between you and that app. Press **Done** when you have signed in (The Curator cannot see sign-ins; an agent harness sign-in also clears on its own once that harness saves in the project).

### Go back to your agent and say "continue"

Return to your agent chat and say **"continue"** (or **"go"**).

The agent calls `get_start`. Only `started` in that answer counts, never what was said in chat.

- **If this agent plans the project:** it calls `get_project_context`, writes the first tasks into the plan with `save_spec` (`merge: you` on every task), and — if the list asked for a repository — creates a **private** GitHub repository using the sign-in it already has. If it is not signed in to GitHub, it asks you rather than searching for keys. Making anything public is always your own word.
- **If another agent harness plans the project:** this agent writes no plan and tells you to open the planning agent harness and say **"continue"** there. (`claude-desktop` and `claude-code` count as two separate harnesses here.)

### One agent alone or several

A start list works for one agent or a team of agents:

- **One agent alone:** one agent harness can both plan and build, with nobody checking.
- **Several agents:** 1 to 4 builders and 0 to 4 checkers (an agent that plans or builds cannot also check), 1 to 12 first tasks, and at most 4 tasks running at once.

### Put away

If you do not want a waiting list, open the **···** menu on its page (or beside it in the project list) and press **Put away**. Nothing is made, the status becomes **Put away**, and the agent can send a new list. An agent can also take back its own list before you press. A waiting list that nobody presses expires after one day (**Ended**).

### Two lists at once

If two waiting lists name the same project, both show **Two lists for one project** (*Neither can start. Put one away.*) and Home shows *"Two lists for ‹project›"*. Neither can start until you press **Put away** on one of them. At most five lists can wait at once.

### Stopped halfway and Finish

If a step fails or The Curator quits mid-run, the run stops as **Stopped halfway** (*Nothing goes on by itself.*). Home shows *"‹project› stopped halfway — Finish it, or undo it"* (**Look**).

Open the list's page and choose one of two presses:

- **Finish** — runs only the remaining steps, checking each earlier step first so nothing already proven is done twice. (If it was an Undo that stopped, only **Undo** is offered.)
- **Undo** — takes back what was made.

While a start is running or stopped halfway, Backup, the fast lane, and the phone copy (for a ticked brain) hold back that half-made brain or project so nothing incomplete leaves this computer. In a brain you already had, only the new project waits; everything else goes on. The phone's line in Backup says *Not on your phone yet:* with its name. Another start cannot begin until the halfway one is finished or undone.

### Undo and what stays

**Undo** stays on the list's page for **30 days** on the computer that started it (and at any time for a start that stopped halfway). Pressing **Undo** shows a confirmation naming what goes to the Trash and what stays:

- **Turned off first:** the start record is marked off (at a higher version, so nothing arriving from Backup later turns it back on) and orchestration is turned off.
- **Setup's changes:** the instructions and harness connections that this start added are undone by Setup's installer (anything you changed in those files since stays). An agent harness that this start connected is disconnected again, unless another project has used it since: then it stays connected, together with the others that the same press connected. The confirmation and the answer name each one that goes and each one that stays.
- **The brain or project:** goes to the **Trash** only if nothing else was written into it and it has not been backed up, sent by the fast lane, or copied to your phone. If it was backed up or changed since, it **stays**, and you can delete it yourself with **Delete** if you want. It also stays when Backup was connected and then disconnected since the start, because The Curator can no longer know what was sent.
- **It stays undone:** if you take the project out of the Trash on this computer, or connect Backup again, the start stays off here. Restored from the Trash on another computer, it is on there until this computer has backed up twice and the other one once after that.
- **Always stays:** your code folder on disk, any GitHub repository the agent created, and anything already backed up.

### What the press protects and what it does not

- **What it protects:** the MCP server's tools (`propose_start`, `get_start`) cannot reach or call the start runner or Undo. The server only acts on a one-use ticket bound to the exact list and checks shown on screen, after the two-second pause, from the app's own page. Agents are told never to open or press The Curator's page with a browser or screen tool, and a start list never widens what your agent harness asks you about.
- **What it does not protect:** as with any press in The Curator ([what a press proves](architecture.md#what-a-press-proves)), a program or an agent with a terminal on the same computer runs as you and can send local requests or change files directly. The **"The agents are told to ask you first"** items (*Costs extra*, *Goes public*, *Merging*, *Someone new*) are **an agreement, not a lock** — real limits live at your AI provider (spending limits) and on GitHub (token permissions and branch rules).

### You merge

In every project started from a start list, **you merge**. The list shows **You** as `merge`, every task gets `merge: you`, and the planning agent's instructions tell it *Never merge: your person does, unless they tell you otherwise themselves, in this chat* — even in a Team project.

### Update The Curator on all your computers

When you back up after starting a project, the start record travels in `project.json` to your other computers. On another computer, Home shows *"Started on ‹computer› at ‹time›"* with **Open** until you open the project there.

If you start the same project on two computers with two different lists before backing up, Backup marks the record as a conflict and neither list is in force; the page tells you to press **Undo** on one of them and choose who plans in Setup.

**Update The Curator on all your computers.** An older version does not know about start lists. It does not show the Home row, and agents on that computer are not told the rule that the planning agent never merges.

---

## 5n. Take it to the cloud, bring it back

*(v4.27.0)* Leaving this computer for a few hours? Press **Take it to the cloud** on your project's page and paste the copied words into your agent: *"I have to leave. Finish what you are doing or pause at a good point, then take <project> to the cloud."* Cloud agents (Claude, Antigravity, or both) build on draft pull requests in your private GitHub repository, another agent checks the work (the other lab, or a fresh session of the same lab when only one works in the project), and GitHub rings your phone when a pull request is ready for you to merge or needs an answer. When you return, press **Bring it back** and paste *"Bring <project> back."* The full step-by-step guide — one-time setup, the GitHub token right, what every line on screen means, how to stop everything, and what has not been tried yet — is on its own page: [Take it to the cloud, bring it back](user-guide-cloud.md).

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
    U["An agent on this computer<br/>calls The Curator"] -->|"follows the log at once<br/>(1 to 2 seconds)"| M["Middle dot<br/>on for 30 seconds"]
    U --> B["The menu rows read<br/>(at most every 30 seconds)"]
    A["Your agents save,<br/>the app's own check<br/>brings or sends something"] --> B
    H["You open Home"] --> B
    B --> C["Three answers<br/>Needs you · Who is working where · Last heard from"]
    C --> D["Top-right dot: something waits for you"]
```

<a id="what-the-icon-tells-you"></a>

### What the icon in the menu bar tells you

<a id="the-icon-itself"></a>![The four drawings of the icon: an empty ring, a ring with a dot in the middle, a ring with a small dot at the top right, and both](images/curator-icon-states.png)

The icon has four drawings, no movement and no number. Point at it and it says what is happening.

| What you see | What it means |
|---|---|
| **Empty ring** | Quiet: nothing waits for you and no agent on this computer just used The Curator |
| **Ring with a dot in the middle** | An agent on this computer just used The Curator |
| **Ring with a small dot at the top right** | Something needs you now |
| **Both dots** | Both |

**When the middle dot comes and goes.** It comes within 1 to 2 seconds of an agent's call to The Curator on **this** computer (a read or a save), and goes out 30 seconds after its last call; each new call starts the 30 seconds again. So a busy agent keeps it on, and it goes out while the agent thinks or writes code for longer than 30 seconds without asking The Curator. Every agent counts, including a chat in the Claude app and one The Curator cannot name. Not counted: another computer, another person, Claude & ChatGPT on the phone or web, an agent that only started and asked nothing, a call that was refused or failed, The Curator's own test of its tools, and a save made only with the command line tool `my-curator`.

**"In use now" is another thing.** On Home and in the menu, *in use now* means an agent used The Curator in the last 10 minutes, and it stays for 10 minutes. So the middle dot can be out while the menu still says in use now.

**When the top-right dot lights, and how it goes out:**

| The top-right dot lights | The top-right dot stays off; the menu still lists it under **Needs you** |
|---|---|
| An agent asks you something, here or in the cloud, or its task is blocked | Skills to add or update, an app update |
| A task waits for your merge (turns calm after you press **Open #n**) | Choices in Health, pages ready for a Shared Brain |
| A person asks you to take or check a task, or to plan | A newer handoff from another computer that waits in your backup |
| The last backup failed or stopped part-way, or GitHub refuses its token | A backup token that still works and ends within 14 days |
| A password or key is in your backup | Nothing was ever backed up (no Backup, no dot) |
| Changes have not been backed up for 3 days | A model that is gone or gets dearer |

The Curator knows of a password in the backup from the last backup made since it was started. The top-right dot goes out when you did it, when you opened the merge with **Open #n**, or when you press **Not now**. Your own press shows at once; other changes show with the next reading (at most every 30 seconds, some only when you open the menu or the app).

**An everyday example.** You ask Claude Code to continue a project: 1 to 2 seconds later the middle dot stands as it reads the handoff. It then writes code for five minutes without asking The Curator: the dot goes out after 30 seconds. When it saves, the dot is back for 30 seconds. Then it waits for your merge: the small dot at the top right stands until you press **Open #n** or **Not now**, or the task is merged.

| Question | Answer |
|---|---|
| **The dot is always on.** | An agent on this computer keeps calling The Curator: each call starts the 30 seconds again. Click the icon to see who works here (a chat in the Claude app is not listed there). In a version before 4.26.2 the dot stayed for 10 minutes after each call: update The Curator. |
| **The dot never comes on.** | Check four things: the icon is switched off (**Settings › General › Menu bar icon**); the agent runs on another computer; it works without asking The Curator; or it is not connected yet (**Setup › Connect your AI agent**). |
| **My agent works but the ring is empty.** | The middle dot only shows calls to The Curator. While your agent thinks or writes code for longer than 30 seconds without reading or saving in The Curator, the dot goes out. It comes back within 1 to 2 seconds of its next call. |
| **The menu says "in use now" but the dot is out.** | They measure different times. The middle dot goes out 30 seconds after the last call; "in use now" on Home and in the menu stays for 10 minutes. |
| **I see two icons.** | Two copies of The Curator are running, for example an older one beside the new one. Quit one: click the icon › **Quit The Curator**. |
| **Where do I switch it on?** | **Settings › General › Menu bar icon** (Windows: **Tray icon**) › **Show the menu bar icon**. It is off by default, and only in the Mac app and the Windows app, not in the browser install. |
| **Windows.** | Same drawings, white on a dark taskbar and black on a light one. Windows often hides a new icon under the **^** arrow beside the clock: drag it onto the taskbar. On a Mac, it may sit behind the notch or in a menu bar organiser. |

- <a id="turning-it-on"></a>**Turning it on.** **Settings › General › Menu bar icon** (on Windows **Tray icon**) › **Show the menu bar icon**, in the Appearance card. It takes effect at once. The checkbox *Hide the Dock icon while it is showing* (taskbar button on Windows) is remembered but does not hide anything yet: the macOS call that would is not safe to use untested.
- <a id="what-it-costs-to-leave-on"></a>**What it costs.** Off, nothing: no icon, no timer, no read. On, it has no poll, no extra file watch and no request of its own, and only one one-shot timeout that puts the middle dot out after 30 seconds. The watch that already watches the settings folder hears the usage log and updates the middle dot at once (1 to 2 seconds). The menu rows are read when you open the menu, when you have just read Home, when an agent on this computer calls The Curator, and when the app's own check (the one that keeps your computers in step) brought or sent something, at most once every 30 seconds; your own press (**Not now**, **Open #n**) reads at once. It never asks GitHub. A quiet check, and a window that is hidden, cause no read.
- **What can be late.** A question from an agent on this computer while **Keep your computers in step** is off, and things that are not about tasks, such as a failed backup, can wait until you open the widget or the app. A reading that could not be completed says so, with its time, instead of saying *Nothing needs you*.
- **Windows.** A left click opens a small panel above the clock (the popover) with the same rows; a right click shows the same rows as a native menu. Arrow keys and Enter move through it (Win+B reaches the icon); Esc closes it. If the panel cannot open, the click opens the native menu.
- **Mac.** The same rows as a native menu; its colours follow the system appearance, not the app's theme.

<a id="what-is-not-finished-and-what-has-never-been-seen"></a>**Not tested.** The icon and its dots were seen in a real Mac menu bar (v4.26.2, a copy of the packaged app on invented data). The menu has not been checked there, and nothing on a real Windows computer: its rows, order and wording are covered by suites against the same reading Home uses, and its painting by suites that draw them without Electron. The Windows popover, at 125 and 150 % scaling and with a screen reader, has never been seen.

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
| **Home** (the mark at the top goes there too) | **What needs you**, a box to **ask your brain**, and **Carry on** where you stopped. A first launch opens here. With Pro on, it shows the work of all your agents instead. See [§7d](#7d-home-and-teams-brain) |
| **Your brain** | Your domains: the pages, adding sources, Health. See [§10](#10-manage-your-domains) |
| **Team's brain** | Your **Shared Brains**: one list, and one page for each. See [§7d](#7d-home-and-teams-brain) |
| **Agents' brain** | Your projects: where the work stands, which agents can go on, and what they read first. See [below](#project-context--what-the-screen-shows) |
| **Setup** | A panel on the right that connects and repairs things on this computer. The number under it is what is left. See [§5](#5-first-run--the-setup-panel) |
| **Backup** | Your private copy on GitHub, and the way to your other computers. A number on it counts what waits. See [§15](#15-backup-across-computers) |
| **Pro** | A switch for live pictures of your agents (Home, **All projects**, a project's three tabs) and for more in Ask. Free. Off keeps the calm pages. See [§7c](#7c-simple-and-pro) |
| **Sun / moon** | The light or the dark theme. Also in **Settings › General**, beside the **text size** (four steps, for the whole app) |
| **Settings** | Three tabs: **General**, **AI model & keys**, **Trash**. See [§16](#16-settings) |

**Ask is a button, not a place on the rail.** Home has a box to ask in (**Ask**) and **Add a source**; a domain's page has **Ask ‹domain›**; Team's brain has **Ask a Shared Brain**. All open the same Ask, which answers from **one wiki at a time**: you pick which in the question box. Your earlier conversations are in Ask's own list. See [§9](#9-ask-your-brain).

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
| **Filled violet** | *The* step in front of you. At most one in a card, row or panel | **Choose files…**, **Connect**, **Copy for Claude** |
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

With Pro off a project is **one page**. With Pro on it has [three tabs](#a-project-in-pro-three-tabs), and **Agents' brain** opens on [All projects](#all-projects-every-project-at-once). Open **Agents' brain** and pick a project in the sidebar. With Pro off, from top to bottom:

```text
exhibit-site                               [Continue…] [Setup for this project] ···
Orchestrated: one agent plans, 2 build.

NEEDS YOU ◆1
  "May I test on the real kiosk on Thursday?"             [Copy a reply for Claude]

WHO BUILDS WHAT                                                      Earlier ›
  [ goal · 1 of 5 done ▰▰▱▱▱ ] ──► [ Antigravity · Asks you ] [ Codex · In progress ]

THE LAST HANDOFF                                               All handoffs ›
  Claude · Studio Mac · 03:31
  The printer is ordered. It comes on Friday.
  Next: hang the wall panel                                        Read it all ›

WHAT THEY KNOW AT THE START
  [Brief] [Plan] [2 documents] [1 domain] [+ Add a document or a brain]

Which agent can continue here: 2 of 2 ›  ·  How much they read: 2.1% of their memory ›
```

#### The picture at a glance

**Walk through it, step by step.**

1. **Read the sentence under the name.** It says whose handoff is the newest and who can continue, or that one agent plans and others build.
2. **Look at Needs you.** One row per problem, each with one press. An agent that cannot work stands above, in red, under **An agent can't work**. An agent's question stands there in its own words: press **Copy a reply for ‹planner›**, add your answer, and paste it into the agent that plans.
3. **Look at Who builds what** (only while [one agent plans](multi-harness-guide.md#let-one-agent-plan-orchestrate)). The goal box says who plans and how much is done; the bar has one part per task (press a part to open the task). Each agent has a box with its task and the next one. **Earlier ›** (from the second plan on) shows the plan as it was. With several people, or more than 12 tasks, you see a table with one row per person or agent instead.
4. **Read The last handoff.** The last agent's own words: where the work stands and what comes next. *Only the beginning is shown.* means there is more: **Read it all ›** opens the whole handoff in the panel on the right, word for word, with **Copy** and **Delete**. **All handoffs ›** has the older ones, day by day ([how](#all-handoffs)). If Claude or ChatGPT on your phone or the web left a note in this project, it stands below **The last handoff** under **An idea from your phone**, separate from your agents' work, with **Give it to my agent** and **Delete** ([step by step](user-guide-phone.md#an-idea-from-your-phone-v4260)).
5. **Look at What they know at the start:** the **Brief**, the **Plan**, your **documents**, your **domains**, and **Add** for a document or a brain. Press a tile to read or change it.
6. **Press a line at the foot.** **Which agent can continue here: n of m ›** opens the list of agent harnesses on this computer and on your other computers, with **Check again**, the instruction files and the skills. **How much they read: …% of their memory ›** opens the figures, with **Change window or budget…**.
7. **At the top, Continue…** asks what should happen and with whom, and copies the words for your agent ([how](multi-harness-guide.md#continue-pick-up-where-an-agent-stopped)); **Setup for this project** opens [Setup](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do) at this project; **···** holds **Rename…**, **Delete…** and the other project actions.

**Three words.** A **save** is one write by an agent. A **handoff** is what a save leaves for the next agent. The **latest handoff** of each agent harness on each computer is what the next agent gets; the one before it stands beside it (*The handoff before the latest*). [Every handoff is kept in full](#kept-in-full) from v4.24.1 on; an older one may have only its headline.

**The page shows; it does not write for your agents.** Yours to change here are the **brief**, the **documents** and when they are read, the **brains** a project searches, and the window and reading budget. Agents write the handoffs. You can delete a handoff but not edit it.

**Before the first save** the page shows three steps instead: connect an agent harness, tell it about this project, and open your agent harness and say "save where we are". The step you are on has the one button.

<a id="the-needs-you-band"></a>

#### Needs you — the one home of needs-you items

At the top of the page, one row per problem: what is wrong as the title (*"Antigravity doesn't know this project"*), one line of detail and one button, usually **Fix in Setup**; for a newer handoff that waits on GitHub it is **Back up now**. ◆ and amber always mean *this needs you*, nothing else.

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
| **Folder not set** | Not a need. This project's folder is not set on this computer; a quiet line offers the door to Setup |
| **Update available** | Never a need: older skills or an older instruction section still work |

**A word with a fix is its own press** *(v4.20.0)*: a word such as **Not connected**, **Lost its connection**, **1 of 2 skills**, **Instructions old**, **Update available**, **Folder not set**, **Not sent yet** has a border and opens Setup at the step that fixes it, for that one agent harness. A plain word (**Can continue**, **Ready to start**) is a fact and opens nothing.

**The code folder of project ‹project› exists twice** *(v4.20.0)* means a second checkout of the same repository was found. **Fix in Setup** asks one question: which of them is the project's folder. **Keep this folder** is an answer too. Once you choose, the copies that are there now are remembered on this computer and never asked about again; only a copy that appears later asks once more. Two spellings of one folder (for example `~/projects/app` and `~/Projects/app` on a Mac) are one folder, never a second copy. On Home and on the project's page the row names both folders; the list in Setup does not. It counts in Setup's **N left** until it is answered, and goes by itself when one of the two is gone (a disk that is only not connected does not count as gone).

The full list of states is in [§5b](#which-harnesses-count-on-a-project-v4180). A save that *another* computer made under another name is that computer's matter: here it is a plain notice. A need you put off with **Not now**, here or on Home, stays as one small line ([how](#put-away)).

#### The sidebar

**+ New project** is at the top; it asks only for a name and a domain, then **Create project**. Then your projects. Those that need you come first, with an amber mark or a press (**Set folder**, **Send**, **Update**). From 12 projects on there is a **Find a project** field, and the list is grouped, with counts: **Need you**, **Active**, **Idle**. A word that asks for something is its own press: it opens Setup at the step that solves it ([one word per state](#5-first-run--the-setup-panel)). To **rename or delete** a project, use its small **···** menu at the right end of its row, or beside its name on its page ([§10](#projects-inside-a-domain)).

<a id="status-markers"></a>

#### The panel on the right

Details open in a panel on the right, the same one that opens a wiki page. It has a title, the state with one line, the details, and its buttons at the foot. **Esc**, **✕**, **Close** or a click beside it closes it.

A task (or a part of the bar) opens its pull request, its handoffs and its reply. Every other panel is described below: [The last handoff](#the-last-handoff--where-the-work-stands), [Which agent can continue here](#which-agent-can-continue-here--who-can-open-this-notebook), [What they read](#what-they-read--what-every-agent-reads-first), [How much they read](#start-of-a-session-and-the-context-window) and [All handoffs](#all-handoffs).

<a id="not-used-in-this-project"></a>**An agent you do not use in this project** *(v4.24.1)*. Perhaps two of your five agents work on this project, and the others only fill its lists.

1. Open **Which agent can continue here ›** (with Pro on: the tab **Agents**).
2. Press **···** beside the agent, then **Not used in this project**.

It leaves this project's lists and pictures, its needs (on Home too), **Continue…**, **Orchestrate** and **All projects**, on this computer at once and on your others after their next backup. Nothing is deleted: its handoffs stay under **All handoffs ›**, and if it saved the last handoff, that is still said. Your other projects do not change; Pro's Home still draws its work.

Under the agents one quiet line keeps it in reach: *Not used in this project: OpenCode · **Use it again***. If it saves here anyway, its save is taken as always and the line says so (*OpenCode saved in this project 5 min ago*); only your press brings it back.

An agent that **plans** this project, or has an **open task** or a question for you, cannot be put away: the page says which task, and **Open Orchestrate** leads to where you give the work to another. Given a task later, it stands in sight again until that task is over.

If your own edits in an instruction file say "not" or "never", one line says so outside the fold, with **Show your edits**: an edit such as "never save" would be obeyed.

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

Claude and ChatGPT on the web and on your phone cannot start The Curator's MCP server on your computer; they **read** your brain through **Claude & ChatGPT** instead, and can save there once you switch **May save** on. Opened from Agents' brain or from Setup's **Agents**, the same page says *agent harness*: that is the same app, seen from your projects.

### How to choose the right context

**One sentence: the right context, not all of it.** At the start an agent needs three things: the **brief** (your instructions), the **latest handoff** (where the work stopped) and a few **foundations** marked **Always read**. Everything else stays one request away. **The wiki is never loaded at the start**: it is *searched* when an agent needs it.

| At start | Mark it when… | Example |
|---|---|---|
| **Always read** | An agent should not start work here without it | `conventions.md`, `decisions.md`, `architecture.md` |
| **When needed** | It matters sometimes, and the agent can open it by name | `roadmap.md`, a one-off spec |
| **Hidden** | Keep it, but do not even list it at the start. Name it in the brief's *"Read before you…"* if an agent should still find it | an archived proposal, a large appendix |
| *Leave it in the wiki* | It is knowledge that grows with every source | entities, concepts, summaries |

**A short recipe:**

1. **Mark two or three documents Always read** (the **documents** tile under **What they know at the start**, the picker in each row). That set is what every start pays for.
2. **Pick Standard** as the reading budget (**Change window or budget…**) unless you know you need more.
3. **Read the picture.** With a brief of ≈1.2k tokens, a handoff of ≈2.1k, recent saves and the list ≈0.7k and two documents of ≈12k, the start is **≈16k tokens: 1.6% of a 1M window, 8% of a 200k one**. Aim for well under 10 to 15%. If it is higher, mark fewer documents or choose a smaller budget.

### Start of a session and the context window

**What an agent receives when it starts**, in this order: The Curator's guide, the **brief**, the **plan** (only while [one agent plans](multi-harness-guide.md#let-one-agent-plan-orchestrate)), the **latest handoff**, the headlines of recent saves, the list of the other documents, and the full text of the foundations marked **Always read**, up to the **reading budget**.

**How much they read ›**, at the foot of a project's page, draws exactly that, measured on the real answer: the size in words and tokens, its share of the context window, and what is left for the work. It is drawn twice: to scale against the window, then enlarged in named parts. It is measured again after every change. If it does not fit, the panel says *"The start does not fit this window."*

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

**Fit them to the budget**, in the documents panel, proposes which documents to always read. It is a preview (*Now · Proposed · Why*); nothing changes until you press **Apply N changes**.

**Token figures are estimates**: bytes ÷ 4, always shown with "≈". That is usually within about ±20% for English prose, and too low for dense code, JSON or tables.

**A large start arrives in pages.** Claude Code shows a tool's answer of at most ≈25,000 tokens, so `get_project_context` sends whole documents in pages of at most ≈80 KB. Page 1 always has the brief, the handoff and the list; a reply that names a `continuation` is not the whole answer, and the agent must call again until there is none.

#### The word on screen and the word on disk

The names on disk and in the MCP tools never change when a word on screen does. They are the public format ([the on-disk spec](spec/working-state-v1.md)).

| On screen | On disk | In an MCP tool |
|---|---|---|
| **Project** | `domains/<domain>/state/<project>/` | the `project` argument |
| **Handoff** · **The last handoff** | `<project>/<scope>/<machine>/current.md` | the `current` field |
| **Saved under**; older texts say *work-stream* | the `<scope>/` folder | the `scope` argument |
| **Save** · **Save history** · **All handoffs** | `journal.jsonl` (the lines) and `handoffs/` (the full texts) | one `save_working_state` call · the `journal` field |
| **Agent harness** | the `harness` field of a save | the `harness` argument |
| **Brief** | `<project>/project.md` | `save_project_brief`, the `brief` field |
| **Foundations** | the `foundations/` folder and its `manifest.json` | `save_foundation` |
| **Always read · When needed · Hidden** | `read-first` · `on-request` · `not-at-start` | the `atStart` field |
| **Your brain and Team's brain** | the project's list of domains | `knowledgeDomains` |
| **Tasks** | `SPEC.md` | `save_spec` |
| **Domain** | `domains/<domain>/` | the `domain` argument |

#### The parts of the page, in detail

##### The last handoff — where the work stands

It shows the newest handoff, also when that arrives from another computer while you look: who saved it, on which computer and when, and its text. **Read it all ›** opens all of it.

**Continue…** (at the top of the page), then **Copy for ‹agent›**, puts one instruction on your clipboard, filled in for this project:

> *Load the project context for "my-app" in the "work" domain from The Curator
> (get_project_context), read the latest handoff, and continue where the last agent left off.*

Paste it into any connected agent harness. In one that has the project's instruction file, saying `continue` is enough. How handoffs travel between your computers is [explained once](multi-harness-guide.md#what-travels-between-your-computers).

##### Which agent can continue here — who can open this notebook

The panel behind the first line at the foot shows one row per agent harness, this computer first, then each other computer *as of* the last thing that arrived from it, with one word per cell ([the list](#needs-you--the-one-home-of-needs-you-items)) and **Fix in Setup** where something is missing here. Press an agent harness's name there for **Connection**, **Skills**, **Instructions**, **Last read or save**, and **Fix in Setup** when something is missing; else **Open this project in ‹harness›** or **Show the file**. Of another computer The Curator knows only what it saved, never its setup. An agent harness you do not use here reads **Set up later** and never asks for anything. Below it, **Instructions and skills** lists this project's instruction files (`CLAUDE.md`, `AGENTS.md`) and the skills folders on this computer, each once, with one state (**Up to date**, **Update available**, **Instructions old**, **Not checked here**). **Check again** reads everything once more. More: [§13e](#13e-connecting-an-agent-harness-in-the-app).

##### What they read — what every agent reads first

The tiles under **What they know at the start** open these panels:

| Tile | Button in the panel | What you see |
|---|---|---|
| **Brief** | **Edit** (**Write** when there is none) | The brief, and the [editor](#editing-the-brief) |
| **Plan** *(only while one agent plans)* | none: only the agent that plans changes it | The whole plan, to [read](user-guide-whats-new.md#read-the-whole-plan) |
| **documents** | **Add a document…** | A table, **Document · At start · Words · Updated**, with the picker for **Always read / When needed / Hidden** in each row; **Fit them to the budget**; and, for copies from GitHub or a folder, [**Refresh**](#refresh-a-linked-document). Press a row to read the document |
| **domain(s)** | **Add a brain…** | The brains this project may search, each with **Remove** |

The **Plan** tile says who wrote the plan, and every agent reads it at the start. An agent that builds also gets its own tasks with their latest handoffs; the agent that plans gets the list of agents. **When another person plans** ([Team project](multi-harness-guide.md#situation-3-several-people-a-team-project)), you see the goal, the decisions and the tasks; anything else in their plan never left their computer, and the page says so.

| The plan says | What it means |
|---|---|
| *Not written yet* | Tell the agent that plans what you want to reach |
| *The app cannot read this file as a plan* | Its text is still shown. Ask the agent that plans to write it again |
| *A newer version of The Curator wrote this plan* | Update The Curator on this computer |

**Add a document…** offers four ways: **From this computer** (pick a folder, tick the files; copied once, or kept in sync with the folder), **From GitHub** (name a repository, tick the files), **Write one here**, and **Ask your agent to draft them**, which copies a request for your agent. The Curator itself sends nothing to a model.

<a id="refresh-a-linked-document"></a>
**Refresh a linked document.** A document mirrored from GitHub or from a folder is a copy. When the source changes, the documents panel says *N documents have changed at the source. Agents still read the older copy.*

1. Open the project. Under **What they know at the start**, press the **documents** tile.
2. Scroll to **Mirrored documents**. Each source is listed with its age.
3. Press **Refresh**. It reads every source again. A source that cannot be read keeps its old copy and is named (*Not refreshed.*).

A folder is read as it is now: the branch that is open, and changes not committed yet. If you close the panel, a short message still says how it ended.

###### Foundations — what the project tells an agent

Foundations are the reference documents kept word for word for a project — their kinds (**Written**, **Copied once**, **Mirrored**), size limits, and **Always read / When needed / Hidden** marks are explained in [§13b Foundations](#foundations--the-files-that-travel-with-a-project).

#### Project context — the brief, Handoffs and Save history

**A project's memory is your standing instructions and the place where the work stopped.** It *supersedes*: every save replaces the one before it, without a warning, because a problem you solved must be able to stop being true.

| Word | What it is | Where you see it |
|---|---|---|
| **Brief** | Your standing instructions. Agents read it on every start and write it only when you ask | The **Brief** tile |
| **Handoff** | What one agent leaves for the next | **The last handoff** and **All handoffs ›** |
| **Save history** | One line for every save. It only grows, so read an old line as history | **All handoffs ›** |

- **Each computer keeps its own handoff.** That is what makes two computers safe: no two of them ever write one file. A handoff written on another computer says so, and its next steps are worth reading against your own
  checkout before you act on them.
- **Two agent harnesses on one computer** are kept apart by name: each saves under its own.
- A line in the Save history holds at most 200 characters. A cut summary is a shorter label, never lost work.

##### How to organise your work-streams (scopes)

**A scope is the name a handoff is saved under. Your agent chooses it, and you can tell it how.** On screen you see it under a handoff in **All handoffs**, as *saved under …*, only when a save stands under another name than its agent's. Without a rule of yours, each agent harness saves under its own name (`claude-code`, `antigravity`, `opencode`), and that is right for most projects. Read on only if you want more than one handoff per agent.

> **Two agents or two computers for the first time?** Start with [One project, several AI agents](multi-harness-guide.md). If one agent plans and others build, each task has its own handoff and you need no scope rule at all.

###### The five words, side by side

| On screen | On disk | What it is | How many |
|---|---|---|---|
| **Brief** | `state/<project>/project.md` | Your standing instructions | **One per project**, shared by everything below |
| **Saved under** | the `<scope>/` folder | The name of one thread of work: `claude-code`, `auth-refactor`, `session-2026-09-25-docs` | As many as are used |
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

**What each one costs.** With one stream, saves made with v4.24.1 or later and **Keep all** on stay in full in **[All handoffs ›](#all-handoffs)**; with **Latest only** (or before v4.24.1), only the latest handoff and the one before it keep their full text and an older save keeps its headline. With one scope per session, **Earlier work** gets longer; name the topic, not only the date. With one per work-stream, reuse the name while the work continues: a new name for the same work splits its history.

**Several computers.** Back up before you start and after your last save, or turn on the fast lane. The brief has no computer in its path, so edit it on one computer and back up before you edit it on the other. The whole picture, and what travels by git: [Situation 2](multi-harness-guide.md#situation-2-one-person-two-or-three-computers).

<a id="several-agent-tools-on-one-computer"></a>**Several agent harnesses on one computer.** The instructions your agents get tell each one to save under its own name, and a save that names its agent harness but no scope goes to that name too. Nothing refuses a save under a shared name; the app notices it afterwards, when the two have taken turns, with a red notice: *"Two agents are writing the same handoff."* Measured in September 2026 in Claude Code: Sonnet 5 used its own name in 8 of 8 runs, the small Haiku 4.5 in 3 of its 5 saves. So look once at **All handoffs** after each agent's first save.

- **An open conversation does not see another agent's saves by itself.** Say `continue`, and it reads the project again; if it does not, start a new conversation.
- **Working in parallel, let each agent open its own handoff by name** (*"resume `claude-code-ui`"*), because `latest` opens whoever saved last. To hand one piece of work over, `latest` is right.
- **Reading another agent's handoff is always safe**; only saving into it is not.
- **Hooks** ([§13c](#hooks-what-they-can-do-on-your-harness-and-what-they-cannot)) hand over the newest handoff at the start and ask for a save under the agent's own name. To pin another name, add `--scope <name>` to their commands.

**The handoff before this one is kept.** Every save replaces the handoff. The one before stays beside it as `previous.md`, one copy, never more. When one session saves several times, the copy stays the one the session found, not its own save of ten minutes ago. If a detail is missing, ask your agent: *"read the previous handoff"*. You yourself can read [every one of them](#kept-in-full).

**A newer save elsewhere is mentioned.** When your agent opens a handoff by name and a later save exists under another name or computer, it is told.

**Handing a session over.** Ask for a **complete** handoff (*"save a complete handoff now; we are continuing elsewhere"*), wait until the agent confirms the save, back up if you change the computer, then open the new session with:

> *"Resume project `lumina` from The Curator: call `get_project_context` with scope `latest`, tell
> me which scope you opened and the rules you are following, then continue from its next steps."*

###### Three questions people ask

<a id="do-i-keep-one-handoff-or-make-new-ones"></a>**"Do I keep one handoff and let it be overwritten, or make new ones?"**

Both are right, for different work, and the scope line in your brief decides.

| | One handoff (the same name every time) | New ones (a new name) |
|---|---|---|
| **Right when** | You only need *where things stand now* | Each session's handoff should stay, or several threads run side by side |
| **What you keep** | Every save in full in **[All handoffs ›](#all-handoffs)** (saved with v4.24.1 or later and **Keep all** on); with **Latest only**, the latest and the one before it in full and older ones as a headline | Every handoff in full |
| **Resuming** | Always simple | `latest` opens the newest; name a scope for another |
| **The cost** | With **Latest only** (or before v4.24.1), older full texts are gone; with **Keep all** on, they are in **[All handoffs ›](#all-handoffs)** | A longer **Earlier work** list |

Do not start a new name for work that simply continues.

<a id="do-i-need-both-claudemd-and-agentsmd"></a>**"Claude Code reads `CLAUDE.md`, Antigravity reads `AGENTS.md`. Do I need both files?"**

Yes, if you use both. Claude Code reads `CLAUDE.md`; Antigravity reads `GEMINI.md` and `AGENTS.md`, not `CLAUDE.md`; Codex, OpenCode and Cursor read `AGENTS.md`. **Setup for this project** writes the short section into `AGENTS.md` and adds a one-line `CLAUDE.md` holding `@AGENTS.md` so Claude reads it too. **Keep your rules in the brief, in one place**: the files only send each agent there. The section, for a project `lumina` in the domain `acme`:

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

**2. Claude Code and Antigravity, same project, same computer.** Let Setup write the section into `AGENTS.md` and point `CLAUDE.md` to it (`@AGENTS.md`). Each agent saves under its own name, so nothing more is needed. If each runs several threads, add the `<harness>-<topic>` line and start each one by name. To let one of them plan for the other, [orchestrate the project](multi-harness-guide.md#let-one-agent-plan-orchestrate).

**3. Laptop by day, desktop in the evening.** Laptop: the agent saves, **Back up now**, `git push`. Desktop: `git pull`, **Back up now**, `continue`. The agent opens the laptop's handoff and says so; its own save lands in the desktop's own folder.

<a id="knowledge--which-domains-a-project-draws-on"></a>

##### Your brain and Team's brain — which brains a project draws on

The **domain** tile under **What they know at the start** lists the brains this project's agents may search. They are searched when a task needs them and never read at the start. With nothing chosen, a project searches its own domain. **Add a brain…** lists all of them in two groups: **Your brain** (your own domains) and **Team's brain** (the read-only copy of each Shared Brain you are in); the ones already chosen say *Added*, and the last one cannot be removed. Adding a Shared Brain is how a team's knowledge reaches every member's agents. It changes only the project's list, never a brain.

Ask does not widen because of this: it still reads **one** domain, the one you picked ([§9](#pin-a-project-and-the-answer-reads-its-context-too)).

<a id="history--every-saved-note-pro"></a><a id="older-handoffs-and-every-save"></a>
<a id="all-handoffs"></a>
#### All handoffs: read what was written weeks ago *(v4.24.1)*

An agent saves many times a day, and each save replaces the one before it. **All handoffs** is the way back to the older ones.

1. **Open it.** On a project's page press **All handoffs ›**. With Pro on you can also press a circle in **Handoffs, last 7 days**, or a bar on Home; then you stand on that day at once.
2. **Choose a day** at the top. **7 days**, **30 days** and **All** say how many you see (their sum: at the foot). Each day has a bar: the higher, the more handoffs. **Pink** means their text is here, **grey** means only the headline was kept. **‹** and **›** beside the day's name go to the day before and the next one.
3. **Press a handoff** at the left. Its text stands at the right: *Where it stands*, *What comes next*, *What to watch for* and the rest. **The whole handoff, word for word** shows it as the agent wrote it. The line above the text says which agent, on which computer, with which model and when; with Pro on also how large the handoff is.
4. **Search.** Type a word in **Search all handoffs**. It looks through all headlines and texts of this project that are here and marks what it found (the newest 60).
5. **With the keyboard:** ↑ ↓ go from handoff to handoff, ← → from day to day, **/** goes to the search, **Esc** empties the search and then closes.

*For example:* type *printer* to find the evening an agent found out why it stopped.

**Where a text comes from** is said at its row:

| It says | It means |
|---|---|
| nothing | The text is kept in full |
| **from your backup** | A text from before v4.24.1, found in your backup's history **on this computer** (or in what was sent to keep your computers in step). The Curator asks GitHub nothing for it |
| **only the headline was kept** | No copy of the text is left on this computer. **Read the next one ›** opens the handoff that replaced it |
| **deleted from the folder** | Somebody deleted its text (see below) |
| **its text comes with the next backup of …** | Another computer's headline came in two minutes; its text comes with that computer's next backup |

Without [Backup](#15-backup-across-computers) there is no history to look in, so handoffs from before v4.24.1 have only their headline. An agent that starts is given the latest handoff, never these.

<a id="kept-in-full"></a>**Every handoff is kept in full** *(from v4.24.1 on)*. Each save is also added to a file: one for each day, agent and computer, in the project's folder `handoffs`, such as `2026-12-24_claude-code_my-mac-a1b2c3.md`. It is plain Markdown and goes along with Backup (a year of 25 handoffs a day: about 28 MB).

- **An agent you had open during the update saves the old way** until you quit it and open it again. The project's page names it. A computer with an older version keeps only headlines.
- **To turn it off:** **Settings › General › Keep every handoff in full › Latest only** (this computer). From then on only an agent's last two handoffs stay in full. Files already kept stay.

**To delete old handoffs:**

1. In **All handoffs**, stand on the day and press **Show in Finder** (Windows: **Show in Explorer**). The folder opens; on a Mac that day's file is marked. On Linux there is no such button: open the folder `state/<project>/handoffs` of the domain yourself.
2. Delete there what you no longer need. Or cut a part out of a file.
3. The texts are gone here at once; the headlines stay, marked *deleted from the folder*. Your next backup removes the files there and then on your other computers. For more than five files it asks first, on each computer.

**What this does not delete:** the last handoff and the one before it, until later ones replace them; texts *from your backup*; and what a backup once sent, which stays in the history on GitHub. A password or key in it, blacked out or not: change it where it is used. **Update every computer first:** an older version that joins two versions of a day's file can bring back what you deleted or blacked out, or miss a new save.

**At the foot of a handoff:** **Continue…** on the latest one, else **Open the latest handoff**; on the project's page also **See the tasks at that time** (when one agent plans) and the press that deletes ([below](#deleting-a-handoff)). *saved under …* stands there when the name is not its agent's. **Earlier work (N) ›** at the foot of the panel holds the latest handoff of earlier work, by agent harness, beside where the files live.

A handoff is named after the agent harness that wrote it. Different spellings (`claude-code`, `Claude Code (desktop)`) all read **Claude Code**. To see the work of **all** projects and agents over time, turn on [Pro](#7c-simple-and-pro).

#### Deleting a handoff

**Delete this handoff and its Save history…** is at the foot of the latest handoff; under an older one it reads **Delete all handoffs saved under “‹name›”…**. Both delete **everything saved under that name**, of every computer. The brief, your other handoffs, the foundations and the wiki stay. So do the full texts among the [kept handoffs](#kept-in-full) of their day; [delete them in their folder](#kept-in-full).

1. One card opens (v4.26.0). The question says whose and how many: *Delete this handoff?* for a single save, *Delete Claude's 14 saves?* for more. The picture under it shows the last handoff going to the **Trash**, and the one that is **Last again** afterwards. With Backup on and another computer known, it says *Your other computers follow at the next backup.* With the fast lane on, a save that another computer sent ahead of a backup is counted too; a line says how many of them are only hidden here and not in the Trash.
2. Press **Delete**, or **Keep it**. Nothing is typed. If an agent saves there while the card is open, nothing is deleted: the card shows the new number and you press again.
3. One line says *Claude's 14 saves are in the Trash*. **Undo** beside it brings every save back in one press. The line stays until you close it.

Later you bring them back in **Settings › [Trash](#trash)** with **Restore**. Nothing is ever overwritten: if an agent saved under that name since, Undo says so and leaves both, and the Trash offers `<name>-restored`. The files Finder or Explorer leave in a folder (`.DS_Store`, `Thumbs.db`, `desktop.ini`) do not stand in the way. A deleted idea from your phone is listed by its own first words and its project. The trash exists only on the computer where you deleted, and nothing empties it by itself.

**Two computers.** With Backup on, the deletion reaches GitHub and your other computers at the next backup. A handoff that another computer saves before it hears of the deletion is kept: a new save beats a deletion.

Only you can do this. Agents have no tool to delete a handoff.

#### Reading a handoff

**Read it all ›**, a row in **Earlier work** opens it in the panel on the right: the headline as the title, who saved it, where and when, then the text in its own parts. In **Your brain**, the [Foundations list](#the-pages-tab--wiki--foundations--all) of a domain's Table opens handoffs too. The file itself is `state/<project>/<scope>/<machine>/current.md`, plain Markdown that you can also open in Obsidian.

#### Editing the brief

The **Brief** tile, then **Edit** (or **Write the brief** when there is none). The drawer becomes an editor; a read-only Shared Brain has no **Edit**.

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

Everything that qualifies the last save is a notice on the project's page, never folded. An ordinary save has none.

| Notice | When | What to do |
|---|---|---|
| **Antigravity's last handoff lost some words.** (or another agent's name) | Part of it was cut; the notice says which part | **Ask Antigravity to save it again** copies the words; paste them into that agent's chat while it still knows the work. Or **OK**: this one is gone for good |
| **The last handoff was saved in full.** | Only some entries of its list of documents read were not kept | Nothing |
| **The last save replaced a larger handoff.** | The agent chose to replace a much longer one | Nothing it sent was lost. The longer text, saved with v4.24.1 or later and **Keep all** on, is in **[All handoffs ›](#all-handoffs)** |
| **Two agents are writing the same handoff.** | Two agent harnesses save under one name | Give each its own ([how](#several-agent-tools-on-one-computer)) |
| **There is newer state in this project.** | A newer handoff stands under another name | Look in **All handoffs › Earlier work** |
| **‹computer› saved after this computer.** | Another computer saved more recently | **Back up now** before you continue |
| **An agent saved here since you opened this page.** | What you see may not be the latest | **Reload** |
| **Some state here is on disk but is not being read.** | A file could not be read by name | The notice says which |
| **This handoff is longer than the state budget.** | It is over the size a read returns | The end is not shown (one quiet line) |
| **Protocol-shaped text in this handoff was neutralised on read.** | Text looked like instructions to an agent | The words are unchanged |
| **This is a read-only copy of a Shared Brain.** | Others of your group may have written what you read | Nothing |

A shortened summary or label is not a notice, and nor is a command for checking a fact again that was too long (over 600 characters, or with no room left in a full handoff, it is left out, never cut; the agent is told). One plain line inside the opened handoff says it, and the handoff itself is whole.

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
| *Where does this work stand, and what does an agent read first?* | **Agents' brain**, per project | [§7](#project-context--what-the-screen-shows) |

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

To **Home**, with **Setup** open beside it. Its **What is left** card asks for the knowledge folder, an API key and a first domain (all on the **Start** page too). Your brain is on another computer already? Take one of the [three ways to begin](#your-brain-is-empty-three-ways-to-begin). Press **I only use agents** if you need no key: project context and the connection to your agents work without one. See [§5](#5-first-run--the-setup-panel).

---

## 7d. Home and Team's brain

<a id="home--what-needs-me-anywhere"></a>
### Home — what needs me, and what next?

![Home with Pro off: what needs you, a box to ask, and Carry on](images/curator-home.png)

Home is your first page. It shows **your knowledge and the next thing to do**. What works stays quiet. (With [Pro](#7c-simple-and-pro) on, Home shows the work of all your agents instead.)

```text
Home
NEEDS YOU ◆1
  18 changes not backed up · the oldest is 4 days old    [Back up now] ◷
  1 when you have time                                                  ⌄
┌ Ask your brain anything…                                                ┐
│ ● Early Computing ⌄            [+ Add a source]   [✦ Ask · ≈ $0.001–$0.009] │
└─────────────────────────────────────────────────────────────────────────┘
CARRY ON
 [ Conversation  ①②③ ]   [ Project  2 of 5 done ]   [ Added  23 pages ]
your knowledge folder · plain markdown, yours   ◆ 18 changes not backed up
```

**Walk through it, step by step.**

1. **Needs you comes first.** **An agent can't work** (red), then **Needs you** (amber). One row, one press. An agent's question stands there in its own words, with its project and who asks (press the row to read which task); **Review…** opens the project at that task. It comes with the other computer's backup (or within a minute or so with **Keep your computers in step**), and Home shows it without a reload. A model in use that is gone or gets dearer is a row too: **Choose a model** or **Look at it** opens **Settings › AI model & keys**. The small clock beside a button is **Not now**: it puts the row aside (point at it to read until when).
2. **Ask.** Choose the domain under the box, type your question, and press **Ask** (or **Cmd/Ctrl + Enter**). The price on the button is the price Ask shows. It starts a new conversation on [Ask](#9-ask-your-brain) in that domain and asks at once. If something came in between (the price moved, another answer is still coming, the domain is gone), your question waits in Ask's box and a line says why: press **Ask** there.
3. **Add a source** opens the **Add** tab of the domain in the box. **Map** beside it opens the whole map of that domain. What you typed stays while you visit another page.
4. **Carry on** takes you back where you were: the last **Conversation** (with the numbered pages its last answer quotes), the last **Project** (how much of its plan is done, and how many agents are at work; without a plan, when it was saved) and the last source **Added** (its pages by kind). Without projects you see your last two conversations.
5. *(v4.26.0)* **Simple and Pro use the same compact Needs you card and fold.** At rest, **Needs you** shows three rows (plus every red, refused, failed-backup, cost and Send row; in Simple also what stopped: the exchange with a team, a held-back change, the handoffs between your computers, a start halfway, and a key in your backup). When more needs, **When you have time** (updates, Health choices) or **Put off** items exist, one line under the card counts them and unfolds them in place. Nothing under **When you have time** is counted on the rail.
6. **The last line** shows your backup's state (such as *backed up 12 min ago*, *2 changes not backed up*, *backup failed · Open Backup*, *automatic backup paused*, or *only on this computer · Back up…*), using the same reading as Pro's **Your backup** card, with a link to **Backup** when attention is needed, beside where your knowledge lives.

**When Home could not read something**, it says what (*Your brain and Backup could not be read just now…*), with **Check again**. It then never says that nothing needs you, and what it knew before stays on the list. Until Setup's first check has answered, the line reads *Nothing needs you · Setup not checked yet*.

**On a first launch** Home shows three steps (drop in what you read · it becomes linked pages · ask, with the source beside it). The ask box appears once there is an API key and a domain; until then Setup's own row says what is missing.

Below the needs, the rules:

| List | What is in it |
|---|---|
| **An agent can't work** (red) | Connecting an agent failed |
| **Needs you** (amber) | What only you can do: a step in Setup, changes not sent yet (a Team project, or a folder without a remote), a task somebody asks you to accept, an agent's question (also from another computer), your merge, pages to send, a backup that failed or waits for 3 days, a save under another name, a model in use that is gone or gets dearer |
| **When you have time** (grey, in the fold) | Updates that are available, choices in Health |

- The number on **Home** in the rail counts the red and amber rows.
- <a id="put-away"></a>**Putting a warning away** *(v4.26.0)*. Every warning first offers its fix. Beside it stands a **Not now** button (or the clock button on a closed row in Home):
  - **Not now** (*back tomorrow*) on what is serious: a backup that failed, a refused key, a password in the backup, an agent that can't work or waits for your answer, a model that costs more. The number at **Needs you** keeps counting it, here, in the rail and in the menu bar. For example: *The last backup failed*, you are in a meeting, press **Not now**. Tomorrow the row is back, unless a backup worked in between.
  - **Not now** (*back in 3 days*) on everything else. It leaves the number for that time.
  - **OK** on what happened once, such as a handoff that lost some words, or a press that did not work. That one is gone for good; if it happens again, you see it again.

  After **Not now**, Home counts it on the line under the needs (*1 put off, back tomorrow*): open that line and press **Show again**. On other pages a small line stays, **◆ 1 snoozed on this computer only · back tomorrow**, what it is, and **Show**, which brings it back at once. It also comes back by itself as soon as the matter changes or gets worse. **Not now** never means yes: nothing starts and nothing is spent. It counts for this computer only and holds after a restart. Where there is nothing for you to do, there is no card, only one quiet line. In **Setup**, and where something could not be read, there is no **Not now** yet. Setup goes on listing what you put off here, so its **N left** can be higher.
- **An agent harness counts as in use here** when it is connected now, called The Curator in the last 14 days, or saved the project from here in the last 30. Only those can need you. Others read **Set up later**.
- **Nothing is guessed.** A domain or project never checked on this computer reads *Not checked*, and Home says so instead of *Nothing needs you right now*. The free Health check runs by itself, one domain at a time, while the app is idle.

**What left Home** in v4.23.0 is listed in [Where did it go?](user-guide-whats-new.md#where-did-it-go). Who is working where is on Pro's Home, in Setup and in the [menu bar icon](#6b-the-menu-bar-icon-mac-app).

### Your computers — their names

Each computer has a name, such as *Studio Mac*, that you see wherever The Curator speaks of it.

- **The first name** is your computer's own, without the owner's part (*Sam's Mac mini* becomes *Mac mini*). If there is no such part, it is a plain word (*Mac*, *Windows PC*), so your personal name never travels by itself.
- **Rename it** in two places: **Backup** (the link **Rename** under this computer in the picture), or **Setup › GitHub and your computers** (**Rename** on this computer's box, also without a backup).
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
4. **Combine what people sent** *(admin only)* puts everybody's pages together. It is free: no AI is asked. **Where two people say different things, the page shows both, with who sent each and when.** Nothing is dropped, and nobody decides for you. Two facts are set side by side when their words are nearly the same: two that disagree in quite different words both stand on the page without the mark, and two that are only alike can get it. (v4.22.0: **update The Curator on every computer that combines**, because an older version still lets the AI choose between two facts.)
5. **Who wrote it**: everyone who has sent pages, with their share; an admin removes a person in that person's drawer. **That erases everything the person sent** and rebuilds the shared wiki from everyone else; it cannot be undone, and it needs the admin code.
6. **This connection**: whether your GitHub token still works, checked when the page opens. Its **›** opens your GitHub token with **Open GitHub access** ([where you replace it](#github-access)), what is shared, the admin code (**Rotate…**, admin only) and **Leave ‹name›…**. Leaving removes only this connection from this computer: your files and your copy stay, pages you have not sent stay unsent, and you remain a collaborator on GitHub until the admin removes you. **If you are the admin, your admin code goes with it**, and joining again does not bring it back ([what you lose](shared-brain-user-guide.md#leaving-a-shared-brain)).
7. **Projects**: which of your projects use this Shared Brain, and Team projects you can join.

GitHub answers for the repository as a whole: a GitHub token that may only read can still show *GitHub token works*, and then a **Send** is refused with the reason. If GitHub cannot be asked, the row says so; that is not the same as a refused token.

**Invite** *(admin only)*: add the person on GitHub (**Open GitHub**), send them the invite code (**Copy the invite code**), and they join with it. The code is not a password and not your admin code.

<a id="7c-simple-and-pro"></a>
## 7c. Pro — all your agents, in live pictures

The Curator has **one switch, Pro**, on the rail above the sun and moon. It shows how everything is connected and what is happening, in pictures you can press.

![Pro's Home: who is working where, the week of handoffs, and how your knowledge moves](images/curator-pro-home.png)

| Page | With Pro off (the default) | With Pro on |
|---|---|---|
| **Home** | What needs you, a box to ask, Carry on ([§7d](#7d-home-and-teams-brain)) | All your agents: who is working where, the saves, how your knowledge moves |
| **Agents' brain** | One page per project | [**All projects**](#all-projects-every-project-at-once) first, and each project in [three tabs](#a-project-in-pro-three-tabs) |
| **Ask** | Model, length and project behind **Options** | Model, length and project in the question box; model and time under each answer; the running thoughts while you wait; the colour of its kind on each cited page; the domain and age under each conversation |
| **Your brain** | The list of domains: name and age | A quiet line under each domain names the source written last |
| **Team's brain** | **Who wrote it** is one row per person | **Who wrote it** is a table with **Sends** and **First sent** too |

Nothing is locked behind Pro: a warning, a cost, a refusal, a question and the result of a press are there with it on and off. It is free and saved on this computer only.

### Pro's Home, from top to bottom

1. **One sentence** says who is working. **Ask**, **Map** and **Add a source** stand at the top.
2. **Who is working where**: this computer on the left with its agents and **The Curator**, then **Your backup** and your other computers, **Claude & ChatGPT** (with a cloud icon; it stands when it is set up, and also while an idea or a save from the phone is there — even after the connection is removed, with a dashed line), and any team. *In use now* means an agent asked The Curator here in the last ten minutes; *open now* means connected and not asking. Another computer is shown as of its newest save. **Your backup** is a fixed-size card that shows its state sign and words first (*All backed up*, *N changes waiting*, *Backup failed*, *Handoffs stopped*, or the live step while a backup runs), two short lines under it, **Back up now** when a backup answers the state and no row in sight in **Needs you** has that button, a plain **Keep computers in step…** link when offered, and the repository and handoff details on hover or focus (and on the ⓘ button). If the phone copy failed, the card also says *phone copy failed* beside *All backed up*, and the Backup page says why. When an agent reports a cloud worker or a plan, the picture also shows **In the cloud**, a room dial on each computer, and **Left of each plan** at the foot. There is no legend under the picture any more.
3. **Handoffs** on the left (three projects at rest, and a day line below them), paired with **Needs you** on the right (in a narrow window **Needs you** stands first, above **Who is working where**).
4. **What moved since you last looked**: small dots beside projects and tasks that moved since your last visit, and a **you stopped here** bookmark on the day line, kept in this browser only. (There is no separate five-line list any more.)
5. **How your knowledge moves**: agents, The Curator, your knowledge folder, GitHub, your other computers and your phone. A solid line is set up; a dashed one is not. Point at a place to read what goes there, or press it to open it.

Press an agent to open its project, or a computer to open Backup's **Connection**. Nothing moves on the first paint, in a hidden window, or with "reduce motion".

**Read Pro's Home, step by step.**

1. **Follow the lines and signs in Who is working where.** Lines link each agent on this computer to **The Curator**, **The Curator** to **Your backup** and any team, and **Your backup** to your other computers and **Claude & ChatGPT**. With one computer and no backup, one line goes from **The Curator** straight to **In the cloud**. A dashed line is not set up on this computer. A sign travels along a line only when a new reading reports a real event: `?` then a page when an agent asks, a handoff sign when it saves, a task number when a task moves, a handoff or phone sign when news arrives from another computer, a teammate or your phone, and a moving sign on the backup line while a backup runs.
2. **Point at any place, or reach it with the keyboard.** Move your pointer or press **Tab** onto an agent, computer, backup or teammate. Its lines light up, and one line at the foot of the picture says what travels there and what a press opens. On this computer, pointing at an agent row or focusing it with the keyboard also opens a small panel beside the row with its small 24-hour call bars (for example, *asked 14× in 24 h*). Nothing on the page shifts. A screen reader always hears the count (*asked 14 times in 24 hours*). *Example:* you press **Tab** onto Claude Code on this computer and see the small bar panel appear beside it reading *asked 14× in 24 h*, showing that most of its calls happened in the last two hours.
3. **Spot a quiet agent.** If an agent has a task in progress and The Curator has heard nothing from it for **2 hours**, its row turns **grey** with a dashed border and says *no news for ‹age›*. Point at it to read: *The Curator has not heard from it since ‹time›. It may still be coding.* On this computer, that happens when the agent is neither live nor open and its newest read, call or save is at least 2 hours old. On another computer (or a colleague's computer), it happens only when that computer itself was heard from within the last 2 hours and the agent's last save is at least 2 hours older than that moment. If that other computer has not been heard from lately, the agent is not marked quiet. *Example:* Codex on your Studio Mac started T-012 three hours ago, Studio Mac backed up ten minutes ago, and Codex has not saved since. Its row turns grey and reads *no news for 3 hr*. It may still be coding.
4. **Read In the cloud, the computer dial and Left of each plan.** All three of these appear **only when an agent reported a cloud worker or a plan**.
   - **In the cloud.** With one computer the box stands beside it, on the right (after **Your backup** when there is one), and a line leads to it; with another computer or a colleague on the right it stands under this computer. A task that is out stands in this box only: the agent's card on this computer shows the task's project, its last save and whom it leads, and a press on the card still opens the task. The Curator starts no agent and asks no vendor. The leading agent tells The Curator about its cloud workers in its own report (and small letter tiles on the leading agent's row, such as *leads AG CC*, show who it leads). Each cloud worker row shows the agent, its task or project, and its state: *started 35 min ago* while running (pointing adds *last heard …* if heard later), *back 10 min ago, to check* when it returned work waiting for a check, or *no news for 2 hr* in grey when quiet (and *failed*, *stopped*, *‹task› merged* or *not known* when reported). Up to 5 cloud workers stand as rows; any further ones sit on one quiet `+N more` line at the bottom of the box. A helper that failed on this or another computer stands under its leading agent there, until that agent's next handoff, at most a day. Agents that nobody told The Curator about are not there. *Example:* Claude Code on your laptop starts two cloud helpers and reports them. The **In the cloud** box shows *T-019 · started 35 min ago* and *T-018 · back 10 min ago, to check*. A cloud run you started yourself and never reported does not appear.
   - **The dial on each computer.** A small dial in each computer's header shows how much room it has for heavy work (never amber). Its three words are **free for heavy work**, **busy**, and **full** (or *not known now* when there is no fresh reading). This computer shows the word beside the dial; other computers show it when you point or use a screen reader, together with load, cores, free memory and the reading's age. *Example:* your Mac mini is running a long build, so its dial points right and pointing at it reads *Room for heavy work: full · load 9.4 of 10 cores · 1.2 GB free · 1 min ago*, telling you to send the next build to another computer.
   - **Left of each plan.** At the foot of **Who is working where**, small meters show what is left of each plan as each app showed its own agent (*5 h* and *week*), with the time it was read (one shared age beside the heading when all apps were read within 5 minutes, or *as of HH:MM* on older greyed figures, and `?` when a reset time passed without a new read). The Curator asks no vendor: figures appear only when an agent reports them. An app present on the page with no report shows `?` and *not known*. Up to 4 plans appear, with `+N more` for any extra. **Most room now:** names the app with the most room left only when at least two apps have fresh figures and one clearly leads (on a tie, it says nothing). *Example:* Claude shows 5 h at 40 % and week at 65 %, while Antigravity shows 5 h at 85 % and week at 80 %. The foot reads *Most room now: Antigravity*, based on what each app showed its agent 2 min ago.
5. **Read the three projects under Handoffs.** At rest, three projects stand in view (agents in use now first, then newest handoff). The rest sit behind **`N more projects`** with their names beside it; press that line to unfold them, and **Show fewer** to close. If a folded project gets a new handoff while you look, that line glows and names it.
   - **One line per project** (three at rest, agents in use now first, then newest handoff): *74 handoffs and 3 plans · changed hands 6×*. A save of the plan is no handoff, so it is counted apart. *Changed hands* means two saves of a project after each other by another agent or on another computer.
   - **Choose Day, Week or Month.** In Week and Month there is **one box per day**; inside, a bar for each two hours with a handoff (Month: one bar per day). **Day** shows the 24 hours of one day. The stronger the colour, the more handoffs (1 to 8 or more; for Month, 1 to 20 or more). A bar with only an edge is a save of the plan alone. In a narrow window Month leaves out some of the day numbers; every day still has its box to press.
   - **Point at a bar** *(v4.24.1)*. It says when, how many, which agent, on which computer, with which model, and the newest headlines. The nearest bar answers. **Press it** and those handoffs open, [day by day](#all-handoffs), over Home; **×** brings you back.
   - **The letters over a bar** say which agent begins there: where they stand, the work changed hands. *CA* then *AG* means Antigravity went on from the Claude app. In Week, two changes within a few hours stand together: *CA→AG*. The same letters again further on usually mean another computer. Letters without room are left out, the newest stay. Pointing at the bar always names the agent and the computer.
   - **Under a bar** a green ✓ means a task was merged or done there, an amber ◆ that an agent was blocked and asked. They come only from what agents reported in a [plan](multi-harness-guide.md#let-one-agent-plan-orchestrate); without one, none.
   - **At the end of a line** (in a narrow window: under it) stand the project's next step, from its last handoff (point at it to read all of it), **Continue…**, and **Open ›**. An agent that uses the project now stands under its name (**in use now**). When you open **Continue…** and another agent or a colleague saved in this project recently, a quiet line at the top says so (for example, *Codex on Mac mini saved here 4 min ago* or *Ana’s Codex saved here 6 min ago*). It warns and never blocks, so you can still choose what should happen and copy or open for any agent. *Example:* you press **Continue…** on `lumina` and see *Codex on Studio Mac saved here 3 min ago* above the choices. Nothing is locked, so you can wait or still copy the words for Claude Code.
   - **All agents** and **All computers** filter the page when there is more than one; while one is chosen, *changed hands* is not said. Inside the fold, **… projects without a handoff this week ›** opens All projects.
6. **Use the day line, the dots and the bookmark.** Under the handoffs card stands one line for the chosen day (**Today**, **Yesterday** or the weekday, with **‹** and **›** up to 30 days). Up to 7 project signs sit along it, oldest left, newest right (with **`+N` earlier** on the left when more projects saved). Each sign shows the agent's letters, a small ✓ or ◆ if a task changed or blocked, the project name and the time. Point at a sign for its headlines. Press a sign to unfold that project's telling headlines right below, or press **`All N`** to unfold every project of that day. When a new handoff arrives on that day, its sign glides into place on the right.
   - **Dots and the bookmark, and when they go.** A small coloured dot stands beside each project name in **Handoffs** (including folded project names) and beside each task in **Who is working where** that moved since you last looked. On the day line, a **you stopped here** bookmark sits right before the first project saved after your last visit. The Curator records that time in this browser when you leave Pro's Home or hide the window. Stepping away for less than one minute keeps the same time, so the dots and bookmark stay. Leaving for at least one minute moves the mark when you return: older dots and the old bookmark go, and only what moved since then is marked (none if nothing new arrived). *Example:* you hide the window at 14:00 and return at 16:30. Projects that saved after 14:00 carry a dot, and the day line puts *you stopped here* right before the first 14:15 sign. After you leave again for a few minutes and return with no new saves, the dots and bookmark are gone.
   - **Press a day** (its name, or its box beside a bar) to choose that day on the day line; **‹** and **›** go one day back and on, up to 30 days.
   - **What the day tells.** Behind a project sign, or behind **`All N`** for every project of that day, the day tells its story: for each project its last handoff, those that changed a task, and the last one before a longer pause, three together. Press a headline to read it; **All … of the day ›** opens the rest, and the project's name opens the project.
7. **Check the needs beside Handoffs.** At rest, **Needs you** shows three rows, ordered red, refused GitHub tokens, a failed backup, agent questions, merges, colleague tasks, then the rest. Press a row's sentence to unfold its full text. Numbers in the heading, prices on buttons, what a send shares, a cost and a refusal are never hidden behind a press. The quiet foot under the card says when nothing is backed up or automatic backup is paused; every other state of the backup stands on the **Your backup** card.
   - **The merge row.** In Pro, each merge task has its own row (while questions stay on one row per project). It shows the task, its project, and what is known about its check: *‹agent› checked it: passed*, *not checked*, *changed since the check*, or *‹agent› asks for changes*. **Passed means an agent approved it, not that it is right.** Press **Review…** to open the project at that task. When GitHub says the pull request cannot merge cleanly, the row reads *‹task› clashes with main* (the branch your pull request goes into, by its own name) with *GitHub cannot merge it*, and its button is **Open the project**. Home in Pro asks GitHub about open merge pull requests (up to 5 projects) once when Home opens and once when you come back to the window, never in the background. *Example:* *T-014 waits for your merge* shows *Claude checked it: passed* and **Review…**. You still read the change before merging, because passed only means Claude approved it. If `main` moved and broke the merge, the row reads *T-014 clashes with main* with **Open the project**. After you press **Open #n**, the row stays, grey and not counted, and the icon's dot goes out: *Opened 2 min ago, waiting for your merge*. It asks again on news (new commits, a clash, a new review report, closed without a merge) or after 24 hours. A clash, a closed pull request, or one The Curator cannot see on GitHub never turns calm. "Opened" is remembered on this computer only.
   - **A colleague's task.** In a Team project, a task a colleague asks you to do or review has its own row with a person icon, right after questions and merges. It names who asks, the task and the project, and its button (**Read the task…**) opens the project at that task so you can accept or decline. Your agents do nothing until you accept. *Example:* Ana assigns you T-009 in project `docs-site`. Home shows a person icon, *Ana asks you to do T-009 …*, and **Read the task…**.
   - **What never folds.** Some rows stay in view at rest, however many rows stand before them: every red row (**An agent can't work**), every refused GitHub token row, a **failed backup**, every row that says a **price or cost** (a model that is gone or costs more), and every **Send** row (pages ready to send to a Shared Brain). When three or more urgent rows stand on top, one agent question also stays outside the fold. *Example:* even when a failed backup, a refused token and two red connection errors stand on top, a fifth row saying a model costs more or pages are ready to Send still stays visible and never hides behind the fold.
8. **Open the line under the needs.** When more needs, **When you have time** items or **Put off** items exist, one line under the three needs counts them (for example, *2 more need you · 1 when you have time · 1 put off, back tomorrow*). Press it to unfold them inside the card.
9. **Use Not now and Show again.** Press the clock button beside a closed row's fix, or open the row and press **Not now**, to put it off (tomorrow for serious ones, 3 days for the rest). Open the line under the needs to see it under **Put off** with when it comes back, and press **Show again** to bring it back at once.
10. **What stays when you put a serious one off.** Putting a serious warning off (a failed backup, a refused key, a password in the backup, an agent that can't work or waits for your answer, a model that costs more) never hides its count: its number stays in the **Needs you** heading, on the rail and in the menu bar. If it is red, a red ✕ mark stays on the fold line. It comes back tomorrow, or sooner if something changes.

**What it does not show.** Agents that do not save. Another computer's saves before its backup has arrived (the line inside the projects fold says how new its newest one is). Backups. Other people's work in a Team project (it is on the project's page). Days and hours are this computer's. A project with a very long history says *The oldest of these days are not complete*, with the day it is read from. A save dated later than now (another computer's clock is ahead) is counted apart and not drawn, and *Not every save is counted* stands there when a project has more agents and computers than The Curator reads.

<a id="the-your-backup-card-on-pros-home"></a>
### The "Your backup" card on Pro's Home

*(v4.26.0)* When Backup is connected, **Your backup** sits inside **Who is working where** as a fixed-size card. Point at it, tab to it, or press **ⓘ** to see the GitHub repository, how handoffs travel, and whether automatic backup is off. Press **Your backup** at the top of the card to open the Backup page.

| The card says | Lines under it | What to do |
|---|---|---|
| **Backing up…** / **Automatic backup…** | The live step running now | Wait for it to finish |
| **All backed up** (green ✓) | *last ‹age›* · *in step*, *in step: waiting*, or *automatic off* | Nothing to do |
| **N change(s) waiting** | *last ‹age›* · optional *N file(s) held back* or *automatic off* | Press **Back up now** on the card when you want to send them (hidden if **Needs you** already shows a **Back up now** button in sight) |
| **N change(s) waiting** (amber ◆) | *oldest N day(s) old* · optional *automatic paused* or *automatic off* | Press **Back up now** so a lost disk cannot lose those changes |
| **Not backed up yet** | *connected, nothing sent yet* | Press **Back up now** to send your first backup |
| **Automatic paused** | *last ‹age›* · *Back up now resumes* | Press **Back up now** (or open Backup) to decide and resume automatic backup |
| **N file(s) held back** / **N start(s) held back** | *last ‹age›* · optional *automatic off* | Press **Your backup** to see which files or unfinished starts are held back |
| **Stopped half-way** (amber ◆) | *nothing moves until it is finished* | Press **Back up now** to finish the interrupted backup |
| **Backup failed** (red ✕) | *nothing reached GitHub* · *last ‹age›* | Press **Back up now** to try again, or open Backup to see why it failed |
| **GitHub refused token** (red ✕) | *nothing can be sent* · *see Needs you* (or *see Backup*) | Replace the token in **Setup › GitHub access** |
| **Key in backup** (amber ◆) | *it is on GitHub* · *see Needs you* (or *see Backup*) | Open Backup to see the file, replace the key, and remove it |
| **Folder left out** (amber ◆) | *it has its own git* · *see Needs you* (or *see Backup*) | Open Backup to see which folder has its own `.git` |
| **Handoffs stopped** (red ✕) | *last ‹age›* · *see Needs you* (or *see Backup*) | Restart **Keep your computers in step** in Setup; regular Backup still works |
| **Can't check now** | *last ‹age›* · optional *N changes waiting* | Open Backup and check again |

Four extra notices can appear on the second line: *last try failed* (red — a manual backup failed since the last good one; press **Back up now** or open Backup), *asks before deleting* (amber, with *see Backup* — open Backup to answer), or a red ✕ *handoffs stopped*  when the fast lane stopped alongside another state. The fourth is *phone copy failed* (red — your knowledge is backed up, but the copy your phone reads could not be made; the Backup page says why and what to do).

*Example:* after an hour on your `yoga-booking` project, **Your backup** shows **4 changes waiting** and *last 2 hr ago*. Point at the card to check the repository name, press **Back up now** right on the card, watch the card show **Backing up…** with each step, and finish on **All backed up** with a green ✓.


<a id="all-projects-every-project-at-once"></a>
### All projects: every project at once

With Pro on, the first entry of **Agents' brain** is **All projects**.

![All projects: each task on its line from Planned to Merged, then the projects without a plan](images/curator-all-projects.png)

**Projects with a plan.** Each open task is one line with four stops, **Planned → Built → Checked → Merged**. Under each stop sits **who** has that step, **where** it runs (the computer's name, or **in the cloud** with a cloud sign), and **since when** (*in use now*, *started 35 min ago*, *back 10 min ago, to check*, or *no news for 2 hr* when the sign turns hollow). An unassigned stop reads *nobody yet* (or *no check asked* at Checked). One sign stands on the line:

| The sign | It means |
|---|---|
| Filled violet | An agent has it |
| Violet edge | It waits for an agent |
| Amber ◆ | It waits for you |
| Green | Merged |

A violet ring stands only where there is a real sign of life. A task not started says **has room** only when that is known: for a cloud builder a fresh reported figure for what is left of its plan (at least 15 %), for a builder on a computer a fresh room dial that says it is free. Up to six open tasks stand on the page, more only when more than six wait for you. When the planner gave a task to an agent but did not change the plan yet, the task says **Handed out. The plan still says To do.** or **It came back. The plan still says To do.**

When you come back to the page, the signs start where you last saw them and glide to where they are now; **Show again** repeats it. Merged tasks show their **real merge time** (for example *By you, 2 hr ago.*) when GitHub reported it, rather than when the plan file was last saved. A **finished plan** collapses to one line reading **Plan finished**, its task count, how many computers worked on it (when more than one), and *last merge ‹age›* (when known); **All ‹N›** unfolds its tasks in place. It stays on the page for 14 days.

**Projects without a plan** are one row each: who had it last, the next step from the last handoff, and the last save.

**Last sign of life** says when each agent last read or saved. What it does in between, the app cannot see.

**Try it (example: `yoga-booking`):**

1. Open **Agents' brain** with Pro on: **All projects** opens first. Under `yoga-booking`, T-004 shows Codex under **Built** (*Studio Mac · started 25 min ago*) and Antigravity under **Checked** (*in the cloud*).
2. Read the amber button at the top (*1 waits for you*) and press **Answer** on the blocked line. A panel opens with the question: press **Copy a reply for ‹agent›**, paste it into the agent that plans and add your answer.
3. On a *To do* line that says *‹agent› can take it now*, press **Continue…** and choose what should happen and with whom.
4. Merge T-004 on GitHub and come back: its sign glides to **Merged** with the real merge time. Once every task is merged, `yoga-booking` becomes one **Plan finished** line with *last merge …*; press **All 6** to unfold all six tasks in place.

<a id="a-project-in-pro-three-tabs"></a>
### A project in Pro: three tabs

![A project in Pro: the tabs Tasks and handoffs, Agents, What they read, each with its state](images/curator-project-tasks.png)

Each tab says its state under its name.

![The Agents tab: which agent can continue on which computer](images/curator-project-agents.png)

![The What they read tab: what an agent gets at its start, with its size](images/curator-project-read.png)

| Tab | What is there |
|---|---|
| **Handoffs** (with a plan, **Tasks and handoffs**) | Who builds what with the strip of tasks; handoffs over time, one row per agent and computer, a sign for each day with saves (press it for that day); **7 days · 30 days · All**; how it travels between your computers; the last handoff |
| **Agents** | A table: each agent, whether it is connected, what it did on this computer and on your others, and what to do here (**Can continue**, **Connect**, **Set up later**). Under it, **What they follow**: the instruction files and skills |
| **What they read** | What an agent gets at its start, part by part with its size in tokens, how much of its memory that is (200k, 400k, 1M), what it opens only when needed, and **Edit the brief**, **Add a document**, **Add a brain** |

A project without a plan shows first **the last handoff and which agents can continue** as one picture.

---

## 8. Add a source

"Adding" means feeding a document to your The Curator. This is how you build up your knowledge.

> **For developers:** [docs/ingestion-pipeline.md](ingestion-pipeline.md) is the technical deep dive — every stage, every safeguard, the full failure-mode catalogue, the quality contract.

### What actually happens to your document

Add is not "upload a file and store it". The document is read once, taken apart into the ideas and things it is *about*, and those become pages that link to each other — and to pages earlier documents already created.

```mermaid
flowchart TD
    A[Your PDF / Markdown / text / CSV file] --> C[Text extracted]
    C --> D{Readable, and enough of it?}
    D -->|No| X[Refused, and told why<br/>a scanned PDF needs OCR first]
    D -->|Yes| B[Saved to raw/<br/>your original, untouched]
    B --> E[The AI plans which pages<br/>this document should produce]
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

### The full text of a source

*(v4.22.0)* A page is a selection: the AI writes what matters, and leaves the rest out. So The Curator now also **keeps the whole text of every source you add**, beside its summary. Ask and your agents can then find a detail that stands on no page.

| Question | Answer |
|---|---|
| Where is it? | In the domain's folder, in `sources/`: one plain text file for each source. Obsidian's graph, the page lists and Wiki health do not show it |
| Where does it go? | **With Backup, to your own private GitHub repository.** Never to a Shared Brain, a Team project or your phone. The original files (PDF and so on) stay on your computer, as before |
| What if the source is longer than what the AI reads? | The whole text is kept, also the part past the 80,000 characters the AI reads |
| The same file again? | Nothing new. A changed file's text replaces the one before, one text for each source; the earlier one stays in your backup's history on GitHub if it was backed up |
| You delete a summary page | Its text is not used any more, and Health offers to remove it |
| You delete a domain | The texts go to the Trash with it, and come back with it |

> ⚠ **Every word of a document you add then stands in your private GitHub repository,** once you back up. Backup leaves out files that are named like a key or password file, but it does not read what is inside a page, or inside these texts. **Do not add a document that holds a password or a key.**

**For sources you added before.** They have no kept text yet. To keep it:

1. Open the domain and its **Health** tab. A quiet row says, for example, *134 sources have no full text kept · Keep… · free*.
2. Press it. The panel shows the number, the size and where it goes. It reads the original files on this computer, so the number is the real one.
3. Press **Leave out** beside any source you do not want.
4. Press **Keep the full text of 134 sources**. It is free: no AI is asked.
5. You can undo it for 30 days in Health's **Recent changes**, on this computer. What Backup has already sent stays in GitHub's history.

A source whose original is on another computer is named in the panel: press the row on that computer. A source with no readable text (a scanned PDF) is named too.

### Supported file types

| File type | Extension | Example use |
|-----------|-----------|-------------|
| PDF | `.pdf` | Research papers, book chapters, reports |
| Text file | `.txt` | Articles you've copied, lecture notes |
| Markdown | `.md` | Notes from other apps, written summaries |
| CSV | `.csv` | A table saved from a spreadsheet |

**Another kind of file?** The app says what to do with it. A Word or PowerPoint file: save it as PDF. An Excel or Numbers sheet: save it as CSV or PDF. A photo or screenshot: copy the text out into a text file. A saved web page: print it to PDF. A file that is not really text (a Word file or a photo renamed to `.txt`) is refused before anything is sent or charged.

**Tables in a PDF** keep their columns: a row reads like `Team | 12 | 500 | 650`, an empty cell keeps its place, and a small raised footnote mark is written raised (`650¹`), so it is never part of the number. Figures in justified text are not split or joined, and Hebrew and Arabic lines are read in their order.

**Pages with no text** (a scan, a picture, a blank page) are named before the AI is called, and again in the result: *"3 of 4 pages hold no text (scans, pictures or blank pages), and were not read (pages 2 to 4)."* To add them, run text recognition (OCR) on the PDF and add it again. If no page holds text, the file is refused.

A PDF with tables that an earlier version read can be read once more: the dialog says why and what it costs before you press.

> **Text encodings:** save `.txt` and `.md` files as UTF-8. A file saved in another encoding (an older Windows or Mac encoding, for example) is still added, but letters outside plain English, such as č, ž or é, are replaced by a replacement mark (�). The Curator says so, and names the file, before the AI is called and again in the adding's report. Re-save it as UTF-8 and add it again to keep them. The Curator does not guess the encoding: a wrong guess would put wrong letters into your wiki without warning. UTF-16 with a byte-order mark is read correctly. The copy kept in `raw/` stays exactly as you uploaded it.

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

**Nothing is left out without a word.** If the AI planned a page and then did not send it, The Curator asks for that page by itself (one small extra call, counted in the cost). For one source The Curator makes at most 5 such extra calls; after that, or if a call fails, the page is created as a **stub** (a placeholder), marked as one, and the result says so. You can [ask for just those pages later](#pages-that-were-not-written-v4220). A page that was there before is never turned into a placeholder: if the AI wrote nothing for it, the report says it got nothing new from this source.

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
| **Scanned PDFs (image-only)** | Won't work — there's no OCR step. Run text recognition (OCR) first. A PDF with some scanned pages is read, and the others are named |

> The 80k-char-per-call cap is conservative. For now, splitting very long sources by chapter is the safe bet.

### Tips for better results

- **Use descriptive filenames.** `atomic-habits-summary.txt` is better than `notes.txt` — the filename becomes the summary page's slug (v3.0.1-beta.1+), so the file `report-2024.pdf` always lands on `summaries/report-2024.md`.
- **One document per file.** Don't combine ten articles into one file — each document should get its own file so it gets its own summary page. To add many documents at once, select them all and use **batch add** (see above) rather than manually combining them or running the single-file flow over and over.
- **Clean up copy-pasted text.** If you paste an article from a website, remove the navigation menus, cookie banners, and footer text first. Cleaner input = better wiki pages.
- **Mind the rate limits on the free tier.** If you're adding a batch of 5+ documents and you're on Gemini's free tier, expect to hit `429 RESOURCE_EXHAUSTED` partway through — see [§19](#19-api-keys-cost--free-tier).
- **Watch the warnings panel after each add.** If you see "⚠ Source truncated to 80,000 chars" or "⚠ Stub page created", the adding finished but with reduced quality — the warning tells you exactly what to do. Re-adding the same source is safe (see below).
- **A second source on a topic you already have can cost one or two extra calls.** If the AI's reply adds no entity or concept page although the source clearly covers pages you already have, The Curator asks the same model once more, and on Gemini then asks Flash Lite 3.1 once. One line in the result names the models and the extra cost, which is included in what the adding says it cost. It never asks more than twice, and an unrelated, short or first source never triggers it.

### Understanding the adding report (what those "warnings" really mean)

Moved to [the reference page](user-guide-reference.md#understanding-the-adding-report-what-those-warnings-really-mean).

- <a id="when-one-line-represents-many-pages-v3017"></a>[When one line represents many pages (v3.0.17)](user-guide-reference.md#when-one-line-represents-many-pages-v3017)

#### Full reference of ingest-report entries

Moved to [the reference page](user-guide-reference.md#full-reference-of-ingest-report-entries).

- <a id="understanding-the-token--cost-footer-v3017"></a>[Understanding the token & cost footer (v3.0.17)](user-guide-reference.md#understanding-the-token--cost-footer-v3017)
- <a id="what-is-jaccard-similarity-for-the-keeping-both-entries"></a>[What is Jaccard similarity? (for the "Keeping both" entries)](user-guide-reference.md#what-is-jaccard-similarity-for-the-keeping-both-entries)
- <a id="entities"></a>[Entities](user-guide-reference.md#entities)
- <a id="when-the-ai-reuses-a-page-by-its-exact-name"></a>[When the AI reuses a page by its exact name](user-guide-reference.md#when-the-ai-reuses-a-page-by-its-exact-name)
- <a id="related-things-you-might-also-see-during-add"></a>[Related: things you might also see during add](user-guide-reference.md#related-things-you-might-also-see-during-add)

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
| Unchanged | the one that read it, and a gap remains (a stub page, no Key Takeaways, a reading that fell short) | **Read it again to fill the gaps** | The gap is filled. Pages with real text stay byte-identical. One extra reading per model. When the only gap is [pages not written](#pages-that-were-not-written-v4220), the button reads **Write the N pages** and only those are asked for. | A normal add, or the price of those pages |
| Unchanged | the one that read it, before The Curator kept a source's figures (or read a PDF's tables apart), and the source holds figures, code names or tables | **Read it again to keep its figures** | One extra reading adds a Key Facts section and the figures the first reading dropped; nothing already written changes. The dialog says what it will cost before you press, and the batch estimate includes it and names the file. After it, reading it again with this model makes no AI call. | One reading, at the price shown |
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

### Ask, step by step

Ask is **the same for everyone**; the Pro switch changes nothing on it.

1. **Choose the domain** under the box.
2. **Press Options** to choose the **model**, the **answer length** (Short, Balanced, Long) and a **project**. What you changed stands on the button, for example *Options · Long*. With [Pro](#7c-simple-and-pro) on they stand in the question box, and the model and time stand under each answer. **Try once** asks two models the same question side by side; the second answer costs what its line says and is not saved.
3. **Type and press Ask** (or **Cmd/Ctrl + Enter**). The price is on the button.
4. **Read the answer.** Under it: the cited pages as small numbered chips (press one to open the page); a line when pages were left out for space; then **Copy**, **Ask again…**, **Show on the map**, **What it read ›** and the cost. The model's name stands under an answer only when another model answered than the one Ask is set to.

**The price is a range** because one answer can send a thousand tokens (a small wiki, the first question) or about twenty-two thousand (a large wiki, a long conversation). On a model that thinks before it answers, the high end also holds room for hidden thinking; about one answer in twenty thinks longer than that, so read it as "usually at most". **The real cost is on every answer.** A free model says so, and a model without a published price says *price not published*, never $0.00.

The line under the box is there only when something is in the way: **Add an API key to ask**, or *‹model› is not available · ‹model› answers*.

The list on the left shows titles; the dot is the domain's colour. **···** beside the search field filters the list to one domain, or lets you select several. An empty Ask offers an example: **Try: …** puts it into the box and sends nothing.

With Pro on, each cited page's chip carries the colour of its kind (person or thing, idea, source), and each conversation in the list has a line such as *Projects · 2 weeks ago*.

A question typed on **Home** starts a new conversation here and is asked at once, at the price Home showed. When something came in between, it waits in the box and the line under the box says why; press **Ask** to send it. A question from Home carries no project.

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

- **Which model chooses.** The app picks a planning model for the provider that answers you (on OpenRouter, your own Ask model chooses).
- **Your newest writing, a month, a year.** For *"my latest five articles"* or *"what did I write in October?"* the app itself picks the sources by date and always reads them.
- **While it runs** you see **Choosing pages…**, then *Reading 12 pages…*.
- **The cost** is the total and its two parts: *Cost $0.0018 (choosing pages $0.0009 · answer $0.0009)*.
- **If choosing fails**, the answer says *Pages were chosen by matching words* (or *by date*) with the reason, and still reads real pages. A first call that was billed stays in the cost.
- **How the pages were chosen**, with each page's reason, is under **What it read ›**.

### Which model answers Ask

The app never changes your model without asking. The **Model** list is the one in Settings ([§16b](#16b-choosing-your-ai-model)): a model we compared says what it is good at.

| Model | Recommended | What to expect |
|---|---|---|
| **Gemini 3.7 Flash** | Yes, on Gemini | **23 of 31** test questions fully correct, 8 partly, 0 wrong. About **$0.028** and **24 s** a question |
| **Claude Sonnet 5.5** | Yes, on Anthropic | Level with it on the same test, run through the MCP |
| **Gemini 3.5 Flash Lite** (default) | No | Cheaper and faster, less complete: roughly **14 of 31** |

*One measurement on one test set: a comparison, not a guarantee for your wiki.*

An answer from a light model carries one small line: *For the most accurate answers, choose ‹model› for Ask*, with **Choose a model**.

### Latest questions and publication dates

For a question about time, Ask uses the first of these dates that a page has:

| Date | Where it comes from |
|---|---|
| **Published** | Recorded when you add a source, **only if the source itself states its date** (a labelled line, the front matter, a byline). A month alone stays a month |
| **Added** | The day the page entered your wiki |

Dates are never guessed, and the answer says which kind it used. Pages added by older versions have only the day they were added, so an old article added last week counts as new. Health's **Add publication dates** fixes that where the page's own text states its date; it is free, shows a preview and can be undone ([§17](#17-wiki-health)).

<a id="what-was-read-for-this-answer-pro"></a>
### What was read for an answer

Press **What it read ›** under the answer. A panel opens:

- **How the pages were chosen**: by the AI with a reason for each page, by date, by matching words, or *every page fit*.
- **What the AI was given**: pages read (at most 50, about 60,000 characters), titles listed so that it knows what else exists (at most 12,000 characters), and how much of the conversation so far (the last 20 messages).
- **Left out for space**, when a page that matched did not fit. A line under the answer says so too.
- The pages that were read and not quoted; press one to read it.
- The **model**, the **time** it took, the **tokens** and the **cost** with its rates.

The figures were recorded when the answer was written. An answer from before v4.5.0 has none.

### How Ask finds the right pages

On a small wiki, and when choosing by AI fails, Ask finds pages by itself:

1. **A name you mention.** If your wiki has a page for it, Ask reads that page and every summary that links to it. *"List articles by Dr. Tali Rezun"* finds them all, not only those with the name in their title.
2. **Matching words**, over all pages.
3. **What you ask for.** *"Which of these should I write?"* gets a recommendation first; *"list all…"* or *"how many…"* gets a list without doubles; *"my latest…"* is answered by date; everything else gets an explanation. Only your question decides this, not text you paste into it.

Beside the pages it reads in full, the AI gets a list of the titles of the other pages, so it knows what else exists.

### Exact figures, dates and names

*(v4.22.0)* Ask also **looks up the figures, dates, names and versions of your question in the text of every page**, not only on the pages it chose. The lines it finds go to the answer word for word, and a figure is never rewritten. A sentence that stands on two or three lines of an original is found and shown whole, and so is a figure or date cut in two by the end of a line.

- **Other written forms count as the same:** `1,000`, `1.000` and `1000`; `12%` and `12 percent`; `2026-11-08` and `8 November 2026`; `one agent` and `many agents`. When `1.000` could mean one or a thousand, you see it as your page writes it.
- **From the original.** A detail that no page says can still be found in the [full text kept from the source](#the-full-text-of-a-source). The answer then says it comes from the original, and its number opens the source's summary.
- **Not there is said.** When a figure, date or name in your question stands on no page and in no kept text, Ask is told so, and says it plainly.
- **Open at the line.** Press a number in an answer, or a row under Sources: the page opens at the line that says it, marked. A star on the Map that the answer quotes does the same. If the sentence holds no figure, date or name, the page opens at its top.

**What it does not do.** It finds words and figures, not meaning: a question in quite other words still depends on the pages chosen. A question about pages you selected on the Map reads those pages only. A word or figure on very many pages (such as `2025`) finds lines only together with other words of your question. When very many lines fit, Ask takes the best ones and tells the AI that there are more.

### Pin a project, and the answer reads its context too

The **Project** picker in **Options** adds one project's context to your questions: its **brief**, its **latest handoff**, the foundations marked **Always read** and whatever else in it matches your question, up to 40,000 characters. It comes on top of the domain's pages and takes nothing from them. While it is pinned, the **Options** button says *project my-app*.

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

The question box has the **domain**, **Options** and **Ask**.

- **Domain.** A conversation stays in the domain it began in. Picking another one starts a new conversation there. An empty conversation can still change. The list's domain filter only filters the list, with one exception: **New conversation** starts in the domain the filter shows.
- **Project** (in Options): see above.
- **Short · Balanced · Long** (in Options): see [below](#answer-length--short--balanced--long).
- **Model** (in Options): one price per answer. [§16b](#16b-choosing-your-ai-model).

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

**Citations.** Each page gets one number, in the order it first appears; the same number stands on its chip under the answer and on the map. If an answer quotes more than 12 pages, the rest are one press away. Something the model cites that is not a page of this wiki is listed apart as an **unverified mention** and cannot be pressed. When an answer quotes an article's Key Facts supplement, the article is the source and its row says *quoted from its Key Facts*.

> **An answer that ends with "⚠ This answer was cut off…"** reached the length limit. What you see is still useful; ask a narrower question for the rest.

### The Ask interface

<a id="the-page-head--domain-title--save-to-wiki"></a><a id="the-composer--domain-project-length-model"></a>
The sidebar with your conversations, the head with **Save ▾** and **Show the map**, the conversation itself, and the question box.

![The Ask page on an invented demo domain, Early Computing: the list of conversations at the left, one question and its answer with numbered citations, the cited pages as numbered chips, then Copy, Ask again, Show on the map, What it read and the cost, and under them the question box with the domain, Options and Ask with its price.](images/curator-chat.png)

*The Ask page, on invented demo data.*

#### One conversation list, across every domain

Every conversation of every domain is in one list, newest first, under **Today**, **Yesterday**, **Previous 7 days** and **Earlier**. A row has the title and the domain's colour; with Pro on a line under it names the domain and the age (*Projects · 2 weeks ago*). A small hollow square with a name says which project the last answer used. Press a row to open it in its own domain.

<a id="the-one-row-action-rule"></a>
> **Deleting a row** works the same in every list of the app: a plain grey bin that is always visible, then a question. Red appears only on the confirming button.

<a id="save-to-wiki-and-what-it-costs"></a>
### The Map beside Ask *(Map)*

**The Map** draws your pages in 3D beside the conversation and lights the pages an answer read and quoted. It answers one question: *which of my pages is this answer built on, and how do they connect?* It costs nothing: no extra AI call.

**Four ways in:**

| Where | Button | What opens |
|---|---|---|
| The head of every conversation in Ask, beside **Save ▾** | **Show the map** (then **Hide the map**) | the map beside this conversation. The button never moves: before the first question, while an answer runs, after it |
| Under an answer, also an older one | **Show on the map** | the map on that answer |
| A domain's page, beside **Ask ‹domain›**; Home (in the ask box; with Pro on, at the top) | **Map** | the whole map of that domain, large; nothing is asked |
| A Shared Brain's page in Team's brain | **Map** | the whole map of your read-only copy of it |

From the last two, **Back to Home** (or the brain's name) returns to the page you came from, and the conversation you had open is there again. A brain with no pages yet says why there is no map (*add a source first* · *after the first Combine* · *after Get updates*); with the map switched off the button reads **Map is off** and leads to its setting.

Its **✕** closes it. The conversation narrows to one column, and the list folds away while the map is open. **Full screen** fills the window; **Esc** leaves it. The app remembers on this computer whether you want the map open.

```
 ┌ rail ┬──── conversation ───────────┬─────────────────── the map ──────────────────────┐
 │      │ Koji and miso               │ Q2 · How does koji… ▾   Connect two pages  ⤢ ✕   │
 │      │  [Save ▾]                   │ 50 pages read, 8 quoted · in ● Fermentation      │
 │      │ …answer with ① ② ③…         │ [ Move │ Select │ Layers · Research │ − + │ … ]  │
 │      │ Cited pages · 8 quoted      │        ③──④     ①                                │
 │      │ ① Notes on Wild Miso        │       ②  ╲     ⑤ (dashed ring: stands alone)     │
 │      │ ⑤ Haloth Field Notes        │   ⑥───⑦                                          │
 │      │   stands alone              │ what the marks mean             small overview   │
 └──────┴─────────────────────────────┴──────────────────────────────────────────────────┘
```

**One numbering.** ③ on the map is number 3 among the cited pages under the answer. A page that was read but not quoted glints without a number. A quoted page that no link joins to the others has a dashed ring and says *stands alone*. A page quoted only from its title is said beside the count: *50 pages read, 8 quoted (1 from its title only)*.

#### Answer focus

| On the map | What it means |
|---|---|
| **Lit, with a number** | The answer **quoted** it |
| **Lit, no number** | The answer **read** it but did not quote it |
| **Half-lit** | An **earlier** answer in this conversation quoted it |
| **Faint** | Every other page |

Behind an answer the rest of your brain **stays faintly lit**, with its links, in a brain of any size and in both themes; the quoted pages stay clearly the brightest *(v4.22.0)*. The names of the domains stand under their cloud, not on it, and never on each other while there is room. In the light theme the links of a very big brain are drawn paler where very many lie on each other, so you see the pages and not a solid disc.

While an answer is written the map holds still. When it is finished it moves once, so that every quoted page fits. At most 12 quoted pages carry a title; the others show theirs when you point at them, and every one is a chip under the answer. Press a number to read the page.

**The question is the title of the map.** From the second answer on, press it and choose another answer of this conversation; **Back to latest**, in the line below, returns to the newest. In the large map, point at the title: it names the conversation the map came from and how many domains it shows.

**Connect two pages** finds how two pages link. In the panel at the left choose **From** and **To** (a few words narrow the list); it says each step. Press a step to read its page. **✕**, **Esc** in the panel or the button again returns to the answer. A path through two domains uses a page with the same name in both. This is free and worked out on this computer; only **Ask about this link** costs something, its price is on the button.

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

1. **Select.** Press **Select** (or **S**) and drag around pages, or **Shift-click** single ones. Shift adds, ⌥ removes, **⌘Z** undoes (Windows: **Ctrl+Z**). A loop around dots too small to pick says *Zoom in to pick pages here* and keeps your selection. The card at the right says how many are selected (said there only); each of its rows adds pages, with the number at its end: *The answer's pages*, *Read, not quoted*, *Pages they link to*, and **Add pages…** by a few words of the title. **↶** undoes, **Clear** empties. In a small window the card is one line; its arrow unfolds it. Selecting is free.
2. **Read what will be sent.** The question box shows *18 pages from the map* with a suggested question that you can change, and one honest line: *All 18 read in full*, or *31 read in full · 2 in part · 87 by title only*. **Edit** lists the pages. Pages of another domain are named, not read.
3. **Ask about 18 pages** is the one button that costs money, with its price. At most 200 pages at once.

The question reads only the pages you selected, so the answer may say that they do not cover something. It may still refer to an earlier answer of the conversation; such a page is marked *from the earlier answer, not in your selection*. The selection stays for follow-up questions until you remove it.

#### Layers

**Layers** (or **L**) chooses what the map marks. **Research** is the quiet default: the answer, its links and titles. **Everything** turns all marks on. Your own mix is called **Custom**, and the map's head says so: it begins when you change a switch (*Custom* alone changes nothing and says so); **Back to Research** there brings you back (before v4.22.0 it wrongly read *Save to wiki*; it never saved anything).

| Layer | What it marks |
|---|---|
| **Titles** · **Links** · **Domains** | names as you zoom; the answer's links or all of them; domain names and counts |
| **Read, not quoted** · **Earlier in this conversation** | pages the answer read; pages earlier answers quoted |
| **Summaries** · **Entities** · **Concepts** | switch a type off and it turns faint, never gone. **Only** keeps one |
| **Shapes** | ● entity ▲ concept ■ summary |
| **Most linked** · **Nothing links here** | the pages others link to most; pages with no link to them |
| **Added recently** | this week or this month, from the date inside the page |

Quoted pages and your selection are always shown. A number with the lasso sign selects exactly those pages. Your layers are remembered on this computer. In the large map the list of cited pages waits while **Layers** or **Connect** is open, then comes back. **V**, **S**, **L** and **⌘Z** work while Layers is open.

<a id="save-to-wiki-1"></a>
**Keeping what you found.** **Save ▾** in Ask's head is the one place: while the map is open it also offers **Save this view** (the selection, the layers and the answer, kept with the conversation; at most 20). A saved page joins the map in a moment, marked *new*; its card offers **Open** and **Show on the map**.

#### The light map

The map follows the app's light or dark theme. This is not the same as **Light** below, which draws less.

#### How much the map draws on this computer

With **Auto** the map steps down by itself when it stays slow: [how, and how it comes back](user-guide-reference.md#when-the-map-turns-itself-down).

**Settings › General › Map beside Ask**, for this computer:

| Choice | What it means |
|---|---|
| **Auto** (default) | Full while this computer keeps up, also on battery; one level down when it stays slow; one level up again after an hour |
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
| **Answering…** | The text appears as it is written. *Thought for 57s* when the model showed its thinking |

**Stop** ends it and gives you your question back; nothing of that answer is kept, but your provider may still bill what the model had already written. You can go to another page meanwhile: the answer goes on and is there when you return. If it fails halfway, nothing is saved. There is no percentage, because nobody can know how long an answer will be.

<a id="why-the-thinking-part-matters-more-than-it-sounds"></a><a id="three-honest-limits"></a><a id="other-things-that-stayed-true-and-one-that-changed"></a>
**Seeing the model think.** Some models think for most of the time: one that The Curator offers spent 86 to 91% of a 45 to 99 second answer thinking. Press **Show reasoning** to open its notes; they are shut at first. Only models through **OpenRouter** send these notes as text. Claude sends them encrypted and Gemini not at all, so there you see only the clock. The notes are not part of the answer and are never saved. Streaming does not make an answer faster or cheaper; for that, pick a faster model.

#### Copying a question or an answer

**Copy** under an answer, or the small icon under your question, copies the text as Markdown, with its citations. If your browser does not allow it, the button says so.

#### What the cost figure means

*Cost $0.10* is the cost of **that one answer**, not of the conversation. Press **What it read ›** for the details, the tokens and the rates.

- **Thinking costs money too.** On models that think, the hidden thinking is billed as output. That is why the same question can cost much more on one model than its price suggests. Since v4.22.0 The Curator **counts Gemini's hidden thinking** in the tokens and the cost, and names it (*of which 905 reasoning the model did not show*); before, it was left out. Old answers keep the figure they had: where that shows more thinking than output, the line says the older figure does not count it. Spending limits now count the billed cost too.
- **Later answers cost more than earlier ones**, because the conversation so far goes along each time. For a new subject, start a **New conversation**.

### What a good reply looks like

```
Retrieval-Augmented Generation (RAG) combines a retrieval step with
generation, so the model grounds its answer in real documents ①.

The key advantage over fine-tuning is that you can update the knowledge
base without retraining the model ②.

[① RAG]  [② The RAG paper]     Copy · Ask again… · Show on the map · What it read › · Cost $0.0021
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
- **Delete** one with the bin on its row. **···** beside the search field lets you select several. One card shows what goes to the Trash and what stays; press **Delete** (nothing is typed). **Undo** in the line afterwards brings it back, or restore it later from **Settings → [Trash](#trash)**. A conversation being answered or saved to your wiki cannot be deleted until that finishes. If Backup is on, the next backup removes it from GitHub and your other computers too. Pages you saved from it stay. *Example:* you finish a quick test chat in *Early Computing*, press the bin on its row, check the card showing the conversation going to the Trash and *Your pages · Stay*, and press **Delete**. One line says *‹title› is in the Trash* with **Undo** in case you change your mind.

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

A row shows the domain's identity dot, its name, *"312 pages · 2 days ago"*, and its health mark on the right: **◆ N** (choices wait) or **✓**. An **RO** badge marks a read-only Shared Brain. The last thing added to a domain is on its **Add** tab, under **Added recently**.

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
point the app at another `domains/` folder later, use **Setup › Start › Knowledge folder**
([§16](#pick-the-folder-that-contains-your-domains)). Click any row to open that domain.

### What a domain's page shows you

The top of the page:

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
- **Map** beside it, which opens the [whole map](#the-map-beside-ask-map) of this domain;
- **···**, a menu with **Rename…**, **Projects…** (this domain's project list, to create, rename or
  delete one), **New project…**, **Shared Brain…** (Team's brain: this domain's Shared Brain page
  when it is in exactly one, else the list), **Join a Shared Brain…** and **Start a new Shared
  Brain…** (Team's brain's **Start or join** drawer, on that door) and **Delete…** (their confirmations are
  [below](#creating-renaming-deleting)). A read-only copy has no New project or Join / Start.

Then the **tabs**:

| Tab | What it answers |
|---|---|
| **Add** | How do I add to it? (not on a read-only copy: a read-only copy cannot be added into) |
| **Pages**, with the page count | What is in it? |
| **Health**, with **◆ N** when choices wait | What needs my decision? |

**Pages opens first.** An **empty** domain opens on **Add**. The tab you last chose is remembered on
this computer and wins when you come back.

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
and how many updated (or *"nothing new written"* when the run changed no page), how many pages were **not written**, and, as a tag on the row, how many **notes** the run left (a
page dropped, redirected or renamed, a shortened source — the same notes the old report listed).
Press a row to open its **report** in the panel on the right: the new pages, the updated ones,
every note in full, and what it cost.

A file name with accents, curly quotes or another script (*Block Labs’ OCC.pdf*, *日本.md*) is
kept exactly as written, in `raw/` and on the row (v4.11.2; a file added before keeps the name it
was saved under).

The list is read from the domain's log, so it also shows runs from your other computers. The split
into new and updated pages, and the cost, are kept only for recent runs on this computer; an older
or another computer's run says *N pages written* and its report says so.

#### Pages that were not written *(v4.22.0)*

Sometimes the AI's replies for a long source cannot be used. The Curator then makes at most five extra calls for single pages; a page still missing is a placeholder, and it is not counted as written. The source's row in **Added recently** says, for example, *35 pages not written*, and has one button, **Write them** (**Write it** for one), with its price on it.

1. Press **Write them**. It asks the AI for those pages only. You do not pick the file again: the original kept on this computer is read. No other page is changed.
2. If some still fail, the row says how many are left and the button stays. Another AI model (Settings) may do better.
3. **Write them** stops when it has spent 120% of the upper price on the button. The pages it got are kept, the report says what was spent, and the row offers the rest.
4. The row stays in the list, also after many newer sources, until every page is written or deleted.

- **No button?** The row says why. If the original is not on this computer (originals are not backed up) or is another version, add the file again: with the same model it writes only the missing pages and shows the number and price first; with another model it is a full new reading.
- **A page is "not written" only while it holds nothing but the placeholder.** Type anything in it and it is your page: it is not counted, and the button never changes it. A placeholder you deleted stays deleted.
- Pages from older versions may still carry the line *Stub page — AI failed to write this* above real text. Nothing replaces them; delete that line yourself.

Each file shows its price and the button the total. Under the card, *AI model: ‹name›* has **Change** beside it. The tokens and AI calls of a file are behind the ⓘ beside the estimate note; a finished run's tokens are in its report.

Before a file is staged, the line under the card says what a typical article runs on and costs —
*AI model: Flash Lite 3.5 · about $0.04–$0.07 for a typical article* — the same free estimate, for
20 KB of text. 

### Pages

The tab opens with its **picture**, then the list:

```
WHAT IT HOLDS                                        │ SOURCES ADDED · 12 WEEKS
███████████████▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░                     │ ▁ ▃▁  ▅▂ ▁  ▃▁▁▂
Entities 141 pages · Concepts 118 pages ·            │ 33 sources in 12 weeks ·
Summaries 53 pages                                   │ newest 2 days ago
```

- **What it holds** — one bar in shades of the brain's violet (never the page-type colours); the
  counts are on the filter buttons below it.
- **Sources added · 12 weeks** (from the second week that has a source) — one bar per week, read from the domain's `log.md` (one entry per
  source you added; a compile or a repair is not counted), with *"33 sources in 12 weeks · newest
  2 days ago"* under it. An older server that cannot say draws every week as *not known*, never 0.

<a id="rows-or-table"></a>
**Rows or a table.** At the top of the tab choose **Rows** or **Table**. The choice is kept on this computer. (If you had Pro on when you updated to v4.23.0, you start on **Table**.)

1. **Find:** a search box, and **All · Entities · Concepts · Summaries · Domain files**, each with its count.
2. **Rows:** one row per page, **newest first**: its title, a plain **kind** tag (*Entity*, *Concept*, *Summary*; not under a type filter), one figure (*from 4 sources*, *23 links in*, or for a Source *links to 9 pages*) and when its file changed. A **Source** row also shows its **original file** (*turing-1936.pdf*).
3. **Table:** **Page · Type · Path · Links in · Links out · Size · Changed** (no Type column under a type filter). Press a column's head to sort; **Columns** hides or shows any column but Page. Above it, [**Wiki · Foundations · All**](#the-pages-tab--wiki--foundations--all) chooses which documents it lists, and the picture also says the pages' size.

**Every row opens the page in the reader on the right.** A Source's reader shows
its original file at the top (*RAW turing-1936.pdf*, with **Reveal in Finder**), or says it is not
on this computer — originals are never backed up. *Links in* counts the other pages that link to this
one; *Links out* counts the distinct pages it links to; *from N sources* counts the Sources that
link to it.

On a large domain the first **150** matching rows are drawn, with *"150 of 3,410 · Show more"* under
them; each press adds the next 150, and typing a search or changing the kind starts again at 150.
When the domain holds `.md` files outside the three page folders, a line under the list says so —
*"3 other files in this domain are not in this list (they are not in the three page folders)."* —
so the Pages count and the list never disagree without a reason.

**Domain files** (the last filter) — everything in the domain that is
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
they are not backed up."*

### The Pages tab — Wiki · Foundations · All

With **Table** chosen, a lens above it chooses **which kind of document** the table lists:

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
of choices that wait (◆). The eight checks are one line, for example *8 checks, 7 clear*: the ⓘ names the clear ones. A read-only copy says *8 checks, 6 clear, 2 not run*: its page list and its link lists are not checked. When something was repaired is in **Recent changes**.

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
| **Delete…** | Removes the project's brief, documents, handoffs and journals from the project list. One card shows what goes to the Trash and what stays; press **Delete** (nothing is typed since v4.26.0). **Undo** in the line afterwards brings it back. The folder is **moved** to `.curator-trash/projects/`, not erased — restore it from **Settings → [Trash](#trash)** (v3.76.0), with its code folder on this computer (v4.21.0) — and if you back up, GitHub and your other computers follow. Its code folder is never touched: The Curator's section in CLAUDE.md and AGENTS.md and the `.curator-project` file stay there until you remove them. If an agent on another computer saves here before that computer has heard of it, that one handoff comes back as a project with this name |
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
- **Delete** — open the domain and choose **··· › Delete…**. One card shows what goes to the Trash: its pages, original files and conversations, and its projects by name. If it has original files, a line says that they are only on this computer. Press **Delete**, or **Keep it** (nothing is typed since v4.26.0). If something changes in the domain while the card is open, nothing is deleted and the card shows the new figures.

*Since v3.73.0,* a deleted domain is **moved to The Curator's trash, not erased**: a hidden `.curator-trash` folder in your Curator data folder. One line afterwards says *‹domain› is in the Trash*, with **Undo**. A domain that Claude & ChatGPT could read is ticked again by hand after it came back.

**To bring it back, open Settings → [Trash](#trash) and press Restore** (v3.76.0) — for a deleted domain or a deleted project alike. It never overwrites: if the name is taken now, it offers to restore under `<name>-restored` instead. Moving the folder back by hand still works, and the [Trash](#trash) section says how. Nothing empties the trash automatically.

If Backup is on, a delete still reaches GitHub on your next Backup, and from there your other computers. The trash copy exists only on the computer where you deleted it, and sources are never sent to GitHub, so for them the trash holds the only copy.

If one of these is refused because something else is writing to that domain right now (adding a source, a backup, an MCP write), you get a clearly-marked **"Not done — the server refused this."** message in the same card — not a silent failure. Wait for the other operation to finish and try again.

Changes are reflected everywhere in the app and in Obsidian instantly — no restart needed. If back up is configured, run **Back up now** soon after a rename or delete so your other computers stay consistent.

> 📖 **Going deeper?** The full reference — schema anatomy, manual setup, custom templates for History / Health / Legal / etc., and (importantly) **how domains relate to each other** (siloed by default, accidental Obsidian edges, the four-level model) — lives in **[docs/domains.md](domains.md)**.

---

## 11. Read a wiki page

Reading a page is not a place you navigate to — it's an **overlay** that opens over whatever you were doing, and closes again. There are two ways in.

**From an answer in Ask.** Press a citation's number, or its page chip under the answer. The page opens immediately, so you can check the claim without losing the conversation underneath.

**From a domain's page list.** Open **Your brain**, pick a domain and open its **Pages** tab
([§10](#pages)). Choose **Rows** (the pages by title) or **Table** (with path, links and size), search, and filter **All · Entities ·
Concepts · Summaries**; the table's **Wiki · Foundations · All** lens adds the briefs, handoffs and foundations agents keep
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

The words of the original are also [kept beside the summary](#the-full-text-of-a-source), so Ask and your agents can find them on every computer.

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

It has **27 tools: 18 that read and 9 that write**. Nine of them are about projects, not pages.

**Which AIs can use it:** every agent harness that can start a local MCP server, with all 27 tools. Claude and ChatGPT on your phone and on the web cannot start a program on your computer; since v4.21.0 they can **read** your brain (13 of the read tools) through **Claude & ChatGPT**, a small server of your own on Cloudflare that reads your last backup, and they can save there once you switch **May save** on ([§15c](#15c-your-brain-on-your-phone-claude--chatgpt)). Everything else stays on your computer, except what your agent itself sends to its model.

**Exact details, through an agent** *(v4.22.0)*:

- A search result shows **the line that answers your question**, not the top of the page. The agent also gets the best matching lines from the whole domain, and is told which figures or names stand on no page. (On your phone, only the line in each result.)
- When an agent saves pages it made from a text (a document, notes, results), it can pass that text along. The Curator compares the two and tells the agent which figures, dates and identifiers are on none of its pages, so it can add what matters before saving. Nothing is refused and it costs nothing. When the pages are saved, the text is [kept beside the summary](#the-full-text-of-a-source), and goes to your GitHub with Backup; a dry run keeps nothing.

#### Connecting your tools

**Setup › Agents** ([§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)) connects the Claude app, Claude Code, Codex, Antigravity and OpenCode with a press, and any other with one prompt. Restart the agent harness afterwards, not The Curator.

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
  handoffs/                         every handoff in full, one file per day, agent and computer (v4.24.1)
```

*(`<scope>` is the name a handoff is saved under, normally the agent harness's own; [the words on screen and on disk](#the-word-on-screen-and-the-word-on-disk).)*

A domain can hold many projects that share its wiki. The files travel with **Backup**, and you can open them in any editor. Your agent reaches them through the MCP, so in practice you say `continue` at the start and *"save where we are"* at the end.

> **This needs an agent harness that runs on your computer.** Connect it in **Setup › Agents**.

### The one rule that matters: state versus knowledge

> **State supersedes. Knowledge accumulates.**

Your wiki only grows: every source adds to a page. That is right for knowledge and wrong for a handoff, because a problem solved on Tuesday would come back on Wednesday ([how saves replace each other](#project-context--the-brief-handoffs-and-save-history)).

| What you want to keep | Where it goes |
|---|---|
| A wrong turn you took this week | **The handoff** |
| A lesson from many such mistakes | **A wiki page** (ask your agent to save it) |
| "84 tests were green before my change" | **The handoff** |
| How a part of the system really works | **A wiki page** |

What you want to keep for good does not belong in a handoff: [every save replaces the one before it](#project-context--the-brief-handoffs-and-save-history), without a warning.

### Why there is a computer name in the path

Two computers that wrote to one handoff file would overwrite each other in a backup, so each has its own folder and nothing can collide ([how handoffs work per computer](#project-context--the-brief-handoffs-and-save-history)).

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
| You, in the app | **Agents' brain → the project → the Brief tile → Edit** (**Write the brief** when there is none) |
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

Elsewhere, name the project (*"Resume Lumina."*) or press **Continue…** on the project's page and paste what it copies. What the agent does:

1. If you named a project, it takes that one. Otherwise it looks for a **`.curator-project`** file in its folder or a folder above: one line, `domain/project`. Setup writes it; **Copy marker line**, in the project's **···** menu in **Agents' brain**, gives you the line for pasting.
2. Without a name it lists your projects and asks. It does not guess.
3. It reads the brief, the foundations marked **Always read** and the newest handoff.

### Foundations — the files that travel with a project

**Foundations** are the documents a project is built on: architecture, firm decisions, conventions, a roadmap. They are kept **word for word** and travel with Backup, so every agent on every computer can read them, also where the project's repository is not.

![Three source boxes, Foundations, Working state and The wiki, lead into one call, get_project_context, which returns the brief, the latest handoff, the list of foundations and the text of those that changed since the caller last read them.](images/curator-context-model.svg)

**What belongs there:** what every agent should have read before it proposes anything, and what changes with releases, not with days. Not the state of the work (a handoff) and not knowledge you want to search (the wiki). One project can hold documents from up to 8 sources at once. One document may have 512 KB; a project should stay within 200 KB together, and the app tells you when it does not. A file whose name is taken gets a readable one (*"lands as …"*).

**Where a document comes from** is kept for each one:

| Kind | Who changes it | How it stays current |
|---|---|---|
| **Written**, or **copied once** | You in the app, or an agent you asked | When somebody edits it (a copy no longer follows the file) |
| **Mirrored** from a folder or from GitHub | Only its source. An agent that tries to save over it is refused | The copy is compared with the source and replaced |

> **A mirrored document has changed at its source?** Press **Refresh** in the documents panel ([how](#refresh-a-linked-document)). The page has no button that deletes a document.

**What an agent gets:** always the list of all documents, with their size; the full text of those marked **Always read**, up to the reading budget; every other one when it asks for it by name. **Being "When needed" is not being hidden.** The mark is kept in The Curator's own list, never in the document. Two or three documents marked **Always read** are a good plan; twelve are too many.

**Which document for which work** is a sentence, not a checkbox, so it goes into the brief:

```markdown
## Read before you…

- …change how anything is built: `architecture.md`
- …re-open a settled question: `decisions.md`
- …write or review code: `conventions.md`
```

For the curious, the three calls behind it: `get_project_context` at the start (brief, newest handoff, list, marked documents); the same with `slugs` to open a document by name; `save_working_state` with `foundations_read`, so the next session knows what changed. `save_foundation` writes a document and is used **only when you ask for it**.

<a id="three-start-states-and-suggest-a-reading-plan-v3652--v3670"></a>

#### Three start states, and "Fit them to the budget" *(v3.65.2 → v4.13.0)*

**Always read**, **When needed** and **Hidden** are set in the documents panel (the **documents** tile), in each document's row ([what each means](#how-to-choose-the-right-context)). A hidden document is still given to an agent that asks for it by name.

**Fit them to the budget**, below the list, proposes a state for each document and shows *Now · Proposed · Why*. It costs nothing and uses no AI: it looks at your brief's *"Read before you…"* list, each document's role and size, and your reading budget. Nothing changes until you press **Apply N changes**.

### Start a project

Press **+ New project** in **Agents' brain**, give it a name and a domain, and press **Create project**. On its page you then do three things, in any order:

1. **Setup for this project**: the project's folder, its instruction file, your agents ([§5b](#5b-connect-an-agent-harness-what-it-needs-and-what-you-do)).
2. The **Brief** tile, then **Write**: what the project is and how to work on it.
3. The **Add** tile (**a document or a brain**), if it has any:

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

**Check it:** **Which agent can continue here ›** on the project's page says for each file whether the section is there and **Up to date** ([§13e](#13e-connecting-an-agent-harness-in-the-app)); `my-curator doctor` says the same in a terminal. The best check is the agent's first reply: it should name the rules of your brief.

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

In the app you see it directly: **All handoffs ›** on a project's page has each of them, **Pro**'s Home shows them for all projects, and **Which agent can continue here ›** says which agent harness read or saved, and when. `my-curator doctor` adds the counts:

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

**Agents' brain › a project › Which agent can continue here ›** (at the foot of the page) opens a panel that shows state and never does the setup: *pages show, Setup does* ([§5](#5-first-run--the-setup-panel)).

- **One row per agent harness** on this computer: whether it is connected, when it last read or saved this project here, what a save on another computer proves ("as of its backup", never a live fact), and **Can continue here**.
- **Instructions and skills**: one list of the project's instruction files (`AGENTS.md`, `CLAUDE.md`) and the skills folders on this computer, each with what it is, which harnesses read it, and one state: **Up to date**, **Update available**, a reason such as **Instructions old**, or **Not checked here** (for example Claude Code's folder: it takes its skills from its plugin).
- **Every row has one door.** A state that Setup can fix is itself the press into Setup; otherwise a harness row opens its details and a file row the instruction files.
- **Route marks** say how each piece reaches another computer (via Backup, from the project's repository, this computer only) and when.
- **Can continue** is green once that harness has read the project or saved it from this computer; an entry written but never used reads *Waiting for ‹harness› to start it*.
- **Adding a harness** that is not listed is a **Custom agent harness**: a name and a prompt, in Setup.

**What it reads, and what it never does.** It reads the harnesses' settings files for one fact, whether they name `my-curator`, and never shows their contents or any other server's entry (those files hold other tools' API keys). It reads your project's marker and instruction files and runs read-only `git` in the folder. It writes nothing; every fix is Setup's, previewed first.

<a id="the-agent-harnesses-tab--three-things-and-one-save-from-this-computer"></a><a id="how-many-computers"></a><a id="why-a-repository-folder"></a><a id="adding-a-harness"></a><a id="adding-a-tool"></a><a id="a-harness-that-isnt-listed"></a><a id="a-tool-that-isnt-listed"></a>
**Two copies of The Curator on one Mac count once.** **A harness that isn't listed** connects as a [Custom agent harness](#connect-a-harness-two-directions) if it can run a local MCP server. ChatGPT and Claude in a browser or on a phone cannot; they read your brain through [Claude & ChatGPT](#15c-your-brain-on-your-phone-claude--chatgpt).

---

## 13f. Orchestrate a project: several agents, one plan

<a id="turn-it-on-two-steps-in-setup"></a><a id="the-six-task-states"></a><a id="where-you-see-it"></a><a id="how-it-reaches-your-other-computers"></a><a id="what-is-not-built-yet"></a>
One agent plans the work as **Tasks** and reviews it; the others build. How to turn it on, what you see, an example day and what happens when a plan
reaches its limit: [Let one agent plan](multi-harness-guide.md#let-one-agent-plan-orchestrate).

**For the curious.** The plan is one file, `SPEC.md`, with one writer: the agent that plans writes it through the MCP tool `save_spec`, and each other
agent only reports on its own tasks when it saves. Only the setting you make in Setup turns this on, never a plan by itself; after **Undo** or
**Turn it off** the plan is shown nowhere and an agent that tries to save one is told why. With it on, an agent gets for each of its open tasks the
newest handoff of that task, also when another agent wrote it before. With it off, it gets the newest handoff of any agent. The **Plan** tile and the goal's panel open it: [read the whole plan](user-guide-whats-new.md#read-the-whole-plan).

### Reporting workers and what is left of each plan *(v4.26.0)*

When one agent leads an orchestrated project, it can report each worker it starts and what is left of each plan:

1. **When it hands work out** — on this computer, on another computer or in a vendor's cloud — it tells The Curator right away (`workers` on `save_working_state`).
2. **When it hears from a worker or the worker ends**, it reports that too. Sending an empty headline (`headline: ""`) sends only this report and leaves its handoff unchanged.
3. **Before it hands out work**, the leading agent reads what is left of its own plan, if it can, and sends it (`plans`) with the hand-out; when The Curator has no reading from the last hour, what it tells the agent at the start names the way (Antigravity `agy usage --json`, Claude app its plan limits tool, Claude Code in a terminal `claude -p /usage`). The agent never estimates and never searches files, keys or logs for it. Your agent app may ask you whether that command may run; you can say no. If it cannot read it, or you or your settings refuse, Home says *not known*. Do not count on it every time: in our trial with invented data Antigravity sent it in 3 of 3 runs and Claude in 2 of 3. The Curator itself asks no vendor.
4. **In its next session**, The Curator hands back the leading agent's own open workers so it checks them before handing out more. A worker without news is not finished.

**What the report keeps.** Each worker's place (this computer, another computer, or **In the cloud**), when it started and was last heard from (for example **started 35 min ago** or **no news for …**), and what is **Left of each plan**. All of it stays in `workers.json` beside the leading agent's handoff. It travels with your own Backup to your other computers, and is never sent to a team or to the phone copy. Home with Pro on shows them under **Who is working where** (**In the cloud**, the dials and **Left of each plan**); with Pro off Home does not.

**Limits, stated plainly.** Agents that nobody reports are not shown. The Curator never asks Anthropic, Google or OpenAI, so a plan figure can be some hours old.

A computer with an older Curator can say "a save waits" after such a report until its own backup; update all computers together.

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

<a id="the-backup-page-v4120"></a><a id="the-backup-page--what-it-shows"></a>
### The Backup page (v4.12.0, live since v4.22.0)

**Backup and your computers** answers one question: *is everything safe, on every computer?* It is one page for everyone: the picture, then what needs you, then the rows. At the top stands **one picture** with one line under it:

```
 Backup and your computers ⓘ                                          [Back up now]
 ┌──────────────┐        1 to send ›        ┌────────┐     MacBook Pro       nothing waiting
 │ Mac mini     │ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ │ GitHub │ ──  Windows PC        up to 41 waiting
 │ this computer│       21 to bring in      │ 8 doms │ ··  Claude & ChatGPT  older than GitHub
 └──────────────┘                           └────────┘
  ● 1 change here is not backed up
    21 changes from MacBook Pro wait on GitHub.
 ┌ 98 original files are only on this computer · 27 MB   ○ Not in the backup   See which files › ┐
 │ Automatic backup · Every 15 min, this computer only                                     ✓ On  │
 │ Connection · you/my-brain                                             ✓ GitHub token works    │
 └───────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **This computer**, **GitHub**, then your other computers and, if you set it up, **Claude & ChatGPT**. *1 to send* and *21 to bring in* stand on the line between this computer and GitHub. Press **1 to send ›** to open the changes panel ([below](#the-changes-panel)).
- **Press Back up now and the picture follows the work**, step by step: this computer lights up while it looks for changes; a question goes to GitHub; a parcel with the number comes here; the two are joined; a parcel goes out. A thing moves only while The Curator really does that step. After about 8 seconds on one step the line says what it waits for and since when (*GitHub is slow to answer. Asked 14 seconds ago.*). Nothing is lost, and you can leave the page.
- **"Your knowledge is backed up" comes as soon as GitHub has your notes.** If you use Claude & ChatGPT, the copy they read is made right after, as a job of its own (*Now preparing the copy your phone reads: domain 3 of 8*; the first time takes a few minutes). You can leave the page, press **Back up now** again or close the app: what was not finished is done by the next **Back up now**. A **Back up now** that only brought in what another computer had sent renews that copy too. If only that copy fails, the first line stays green and a second line says which copy your phone still reads, and why.
- **If it fails**, it stops at its place and says why, what came in, and what is still only on this computer, with one button: **Try again**, or **Fix in Setup** for a refused GitHub token.
- **Lines to your other computers never move**: The Curator cannot see them work. *Up to 41 waiting* means that 41 changes came to GitHub since that computer's last backup; one that only fetched leaves no trace, so it may have some of them already. A box counts what waits **for** that computer; a handoff saved **by** it that is not here yet reads *1 newer handoff from it · Back up now brings it in*. Claude & ChatGPT reads *same as GitHub*, *older than GitHub*, *last sent from here* (another computer may have sent a newer one since), *not made here yet* or *not refreshed*.
- **Rename** is in this computer's box. The repository's address is in the **Connection** row's drawer.
- **A question before deleting** stands in the same line under the picture (below).
- An automatic backup, or a handoff that arrives by itself, is said once, for a few seconds.
- **The line never says "Everything is backed up" while original files are only here.** Your original files (the PDFs and text files in each domain's `raw/`) are never sent to GitHub, so it says *Your knowledge is backed up*. The [full text kept from each source](#the-full-text-of-a-source) does go.
- **◆ only when the backup needs you**: changes here not on GitHub for **3 days or more**; the last backup **failed** (token refused, push refused, a merge stopped); a **secret** is in the repository; a folder with **its own git history** is not backed up; or connected but **never backed up**. Changes waiting to come in, another computer's old backup and your original files are states, never ◆. The rail's **Backup** icon carries the same ◆ N for a need; **while changes wait and nothing is wrong it shows a grey count**; with nothing waiting, nothing. The count stays still while nothing changed; when the computer is too busy to read it, the last number stays and its tooltip says *can't check now*. Home shows the same count and lists the need too.
- **Back up now** stands at the top right, always in the same place: at rest, when changes are old (the line is amber) and while it works (**Backing up…**). It is the violet button only when there is something to send or a need. Only after a failure (**Try again**) or a question (**Cancel**, **Show the pages**, **Delete them**) does a button stand under the picture's line. It also brings in your other computers' changes. The Curator can't undo a backup (ⓘ).
- **GitHub may refuse a backup.** The line says *GitHub refused to take this backup* and why: a rule or a check of the repository, a file larger than GitHub takes, something that looks like a key or password, or a token that may not change workflow files. Settle it on GitHub, then press **Try again**. *GitHub has changes you don't have locally* appears only when that is true, and its button is **Back up now**.
- The original files' row: **See which files ›** opens them: one verdict at the top, then by domain with their sizes, **Show in Finder** (or **Show in Explorer**) per domain, **Copy the list**, and on a Mac one Time Machine line. When some original file names were garbled by an older upload, the domain's **Health** tab has the row *N original file names are garbled* with **Repair…**: a preview first, then the files are renamed and each summary's *source* line follows; it is undone from **Health › Recent changes** for 30 days, until a later change in that domain (a new upload counts). It fixes the names on this computer; your other computers fix their own.
- **The Connection row** opens a panel: the repository, the branch, the folder (with **Show in Finder**), how many files are on GitHub, the GitHub token with **Open GitHub access**, and **Disconnect…** (it asks first).
- **Automatic backup · this computer only** is its own row. It is **off** until you turn it on in its drawer, and can be turned on only while the backup is connected. It **only sends** (never brings changes in, so it never merges); it skips a turn while a backup, adding a source, a Health fix or another write runs; and it **never answers a question for you** — when a send would delete files on GitHub, when GitHub holds changes this computer lacks, or when GitHub refuses the token, it pauses and says *Automatic backup paused · Back up now to decide* until you press **Back up now**. A paused automatic backup is a quiet state, never a ◆ of its own. It renews the copy your phone reads when it sent something. Details: [docs/sync.md](sync.md).
- Your computer's friendly name travels with **Back up now** — see [Your computers — their
  names](#your-computers--their-names). Tokens never travel.

<a id="the-changes-panel"></a>
**The changes panel.**

1. Press **N to send ›** in the picture (when nothing waits to be sent, **N to bring in**).
2. The panel shows the changes by domain (your names for them) and the list of files, **Up** and **Down**.
3. **Send only** sends without bringing changes in first; **Get only** brings in without sending. For everyday use prefer **Back up now**, which does both.
4. When **Send only** or **Get only** is refused, the reason stands on the page, with **Send only or Get only ›** to open the panel again. After any backup that failed, the page offers **Try again** and the same panel, and this computer's line says *Last try failed*.

**Every count is counted one way.** The page, Home and the rail agree: a file Backup would never send (a credential-shaped name, an Obsidian plugin's settings holding a key) is left out of all of them and said once, as *N files look like keys or passwords, so Backup never sends them*.

**If the status cannot be read** (rare: the app's own server did not answer), the page says *The Backup status could not be read.* with the detail and **Try again**. That is not the same as *Not connected*.

**"Last backed up" is the time this computer last completed a backup with GitHub** — a push that actually reached it, a pull, or a connect that finished — recorded at that moment. It is **not** the date of your newest change: after a **Get only**, for example, it is when the pull finished, not when the pulled changes were made on the other computer.

**If Back up now is greyed out**, something else is writing to your wiki right now — adding a source, a Health fix, a Shared Brain push. The page says *A source is being added. Back up now works again after it.* Wait for that to finish; the buttons re-enable on their own. This is deliberate: a backup mid-write would commit a half-written wiki.

#### Files Backup leaves out are never replaced without a copy *(v4.22.0)*

Backup leaves some files out: your original documents (`raw/`), keys and passwords (`.env`, `*.key` and the like) and anything your own ignore rules name. If GitHub holds a file of the same name with **other** content (a brain built with another tool, or a file somebody pushed by hand), GitHub's file comes in and **yours is kept beside it** as `<file>.kept-here-<this computer>-<time>`. Backup says so after the press, also when you connect with **Merge — keep both**.

- This copy **stays on this computer**: it is never sent to GitHub. Compare the two, keep the one you want, delete the other.
- The same content on both sides: nothing is kept and nothing is said.
- If the copy cannot be made (disk full, the file open in another app), Backup stops before changing anything and names the file.
- If GitHub has a file where you have a folder of originals (or the other way round), Backup stops and names it. Before v4.22.0 the folder was removed.
- A backup stopped part-way loses none of these files; the next press finishes and says what was kept.
- A `sources` folder of your own, in a brain built with another tool, is yours: The Curator never reads, replaces or removes its files as its own.

### What gets backed up

| Gets backed up | Stays local only |
|-------------|-----------------|
| ✓ All wiki pages, and the [full text kept from each source](#the-full-text-of-a-source) | ✗ Original source files (PDFs, etc.) |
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

### When Backup asks before deleting

*(since v4.2.1)* If a push or pull would delete more than 5 files, a whole domain, or at least 3 files that are over 10% of what Backup tracks, it stops and asks, and changes nothing: *"Delete 34 pages from GitHub?"* (or *from this computer*, when getting updates would delete them), with **Cancel**, **Show the pages** (*Show the files* when not all of them are pages) and **Delete them**. The question stands in the line under the picture. One or two deleted pages never ask. Adding a changed source again replaces its kept full text; Backup does not ask about that, and automatic backup goes on.

| You press | What happens |
|---|---|
| **Cancel** | Nothing is deleted, here or on GitHub, and the page says so. The next back up asks again if it still applies |
| **Show the pages** | Every page the Backup would delete, in the reader |
| **Delete them** | The same back up runs, with your answer, for exactly that set of pages; if the set changed, it asks again |

The question is on the page in both modes. It stays until you answer it: leave the Backup page and come back, and it is still there. A backup started from another page shows the same question here. To keep pages that another computer removed from GitHub, press **Cancel**, then **Disconnect…** in "···", connect again to the same repository with **Merge — keep both**, and press **Back up now**. Details and examples: [sync.md](sync.md#when-backup-asks-before-deleting).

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
2. Open **Setup** › **GitHub and your computers**, press **Get it from GitHub…**, and enter the **same repository** and a GitHub token
3. Click **Connect Backup**

Your wiki pages and conversations arrive from GitHub. You don't need to create a domain first.

**If you connected with Send this computer’s folder by mistake** (it is the first choice on the Backup page and in Setup), GitHub already has a wiki, so the push is refused and the screen offers **Merge — keep both** or **Start from GitHub’s copy**. Choose either; both work.

### The fast lane: keep your computers in step *(v4.18.0)*

**In plain words.** Think of a postal service between your computers.
- **One switch per computer.** Switch it on in **Setup › GitHub and your computers**, on each computer. It then serves every project.
- **Three different switches.** *Keep your computers in step* carries your agents' notes. *Orchestration* is switched on per project and adds one plan and task reports; the postal service works without it. *Automatic backup* only sends your knowledge folder to GitHub every 15 minutes; it brings nothing in.
- **Letterboxes.** In your private Backup repository each computer has its own letterbox, a branch named `curator-state/<computer>`. Only that computer writes into it. **Never merge these branches.** If GitHub shows a yellow **Compare & pull request** bar for one, ignore it.
- **Who does what.** Your agent asks the receptionist (The Curator's connection, the MCP). The receptionist reads the filing cabinet (the files on this computer, with what has arrived). The postman (The Curator app) carries letters between computers, about every 90 seconds. A save by an agent is also sent at once. To receive, keep The Curator open.
- **Whiteboard and diary.** The plan (`SPEC.md`) and the latest handoff (`current.md`) are a whiteboard: each new one replaces the old. For the handoff, one earlier copy is also kept (`previous.md`). The history (`journal.jsonl`) is a diary: it only grows. The daily files with every handoff in full travel with **Back up now**, not by post; your agents do not read them.
- **A new computer.** Press **Back up now** on it, then **Back up now** on your other computers. From then on they read its letterbox.
- **Nobody is woken.** Say `continue` to the agent on the other computer.

**Back up now** is a decision, so two computers that are both in use wait for each other: a handoff reaches the other one only after **Back up now** on both. The **fast lane** removes that wait for the small things an agent needs.

| | |
|---|---|
| **What it carries** | Only your agents' own working files for each project: handoffs and save history, and, with [orchestration](#13f-orchestrate-a-project-several-agents-one-plan), the plan (`SPEC.md`) and the task reports |
| **When it runs** | While The Curator is open, about every 90 seconds, so a save reaches your other computer within about 2 minutes. It never runs while a backup is running |
| **Where to find it** | Three doors lead to the same card. **Home**: while Backup is connected, you have another computer and the lane is off, the Backup box carries **Keep computers in step…**. **Setup › GitHub and your computers**: **Keep your computers in step**. **Setup › Add this computer**, step 1. |
| **The one consent** | The card **Keep your computers in step automatically?** with **Keep them in step** and **Not now**. It is per computer and off until you press it. **Undo** on the card turns it off; **Disconnect** on the Backup page also turns it off and clears what it received. To turn it off later, **Setup › GitHub and your computers** keeps **Keep your computers in step** with **Turn off** (and **Turn on…** when it is off); no page carries a second switch |
| **What it never touches** | Your wiki, the brief and foundations, your conversations, your files and your project's code. It does not change `main`, your working copy or what Back up now does. It only reads and writes the lane's own branches in your **private** backup repository, one per computer, and a read-only copy kept outside your knowledge folder. Files that look like secrets, and anything over 16 MB, are never sent |
| **How it shows** | The route mark *kept in step · 2 min ago* on a handoff or task that arrived this way; Elsewhere this is called the fast lane. The Backup page's own status stays as it is |
| **When it stops** | It pauses with a plain reason: GitHub refused the token (until a Back up now works), you are offline, this disk was copied from another computer (the lane never sends under another computer's name), or git is older than 2.29. A pause never changes Backup. **Setup › GitHub and your computers** then shows **Keep your computers in step** as **Needs you**, in Simple and Pro, with the reason and one press: **Try again…**, or, when GitHub holds a copy of this computer's handoffs it did not just send (after a restore from an older copy, such as Time Machine), **Check and restart…**. The check restarts the lane from this computer only when GitHub's copy holds nothing this computer lacks; if another computer really sends under this name, it says so and changes nothing |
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
  - **[Kept handoffs](#kept-in-full)**: save by save. What you deleted on one computer stays deleted, what an agent wrote since stays.
- **Two new versions of the same source** *(v4.22.0)*: the full text of the one added last is kept, and the other stays in your backup's history on GitHub. The result says so.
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
- Do not confuse it with a `.kept-here-` copy ([above](#files-backup-leaves-out-are-never-replaced-without-a-copy-v4220)): that one is made for a file Backup leaves out, and never leaves this computer.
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
2. Choose **Disconnect…** in **"···"** beside **Back up now** (or in the **Connection** panel)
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

Each brain you join or create then has its own page in **Team's brain** on the rail: one sentence about where it stands, and one row per task with its own confirm and outcome — **Send** says what it will cost as a typical range (*"about $0.015–$0.086 for 23 pages"*, a stated assumption of one summary call per page, never a measurement of your wiki), and **Combine** (an admin's; it was *Run combine*) is free. An admin runs combine and invites people in Simple too — a permanent **Invite someone** row opens the invite helper (the repository's Collaborators link, **Copy invite code**, and which GitHub token each person needs) at any time, not only on a new brain; rotating the admin code and removing a member are in Pro, and everything they say shows in both layouts. The checklist ticks only from what really happened: **Send your pages** when a push actually sent pages (a push that sent nothing says **Nothing was sent.** or **Nothing new to send.**, never **Sent.**; a domain whose push failed is said in the title, **Nothing was sent: 1 domain failed.** or **Sent, but 1 domain failed.**), **Invite your group** when **Copy invite code** has copied the token, **Get the group’s updates** when a pull brought pages. A read-only member (a PAT with Contents: Read only) sees **Get the group’s updates** and no Send. Team's brain lists each brain as one row. An admin code is made only when you create a Shared Brain; The Curator can't add one to an existing connection (v4.1.2). **Leave** says on its confirm what you lose: pages you have not pushed stay unpushed, and if you are the admin, your admin code goes with the connection and joining again with an invite does not bring it back. Leave is refused while that brain's push, pull, combine or token replace is still running.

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

Moved to [your brain on your phone](user-guide-phone.md#15c-your-brain-on-your-phone-claude--chatgpt).

- <a id="what-it-costs"></a>[What it costs](user-guide-phone.md#what-it-costs)
- <a id="where-to-find-it"></a>[Where to find it](user-guide-phone.md#where-to-find-it)
- <a id="step-1-what-it-reads"></a>[Step 1: What it reads](user-guide-phone.md#step-1-what-it-reads)

### Step 2: A GitHub token that can only read

Moved to [your brain on your phone](user-guide-phone.md#step-2-a-github-token-that-can-only-read).

### Step 3: Your free Cloudflare account

Moved to [your brain on your phone](user-guide-phone.md#step-3-your-free-cloudflare-account).

- <a id="step-4-add-it-to-an-app"></a>[Step 4: Add it to an app](user-guide-phone.md#step-4-add-it-to-an-app)
- <a id="step-5-checking"></a>[Step 5 is gone since v4.22.0: see Step 4](user-guide-phone.md#step-4-add-it-to-an-app)
- <a id="using-it"></a>[Using it](user-guide-phone.md#using-it)
- <a id="saving-from-your-phone"></a>[Saving from your phone](user-guide-phone.md#saving-from-your-phone)
- <a id="once-it-is-set-up-the-row-in-setup"></a>[Once it is set up: the row in Setup](user-guide-phone.md#once-it-is-set-up-the-row-in-setup)
- <a id="remove-claude--chatgpt"></a>[Remove Claude & ChatGPT](user-guide-phone.md#remove-claude--chatgpt)
- <a id="privacy-and-safety"></a>[Privacy and safety](user-guide-phone.md#privacy-and-safety)
- <a id="not-in-this-version"></a>[Not in this version](user-guide-phone.md#not-in-this-version)

---

## 16. Settings

Moved to [the reference page](user-guide-reference.md#16-settings).

- <a id="the-page--one-sentence-and-four-tabs"></a>[The page — one sentence and three tabs](user-guide-reference.md#the-page--one-sentence-and-four-tabs)
- <a id="general--updates-appearance-pro-and-the-system-check"></a>[General — updates, appearance, Pro and the system check](user-guide-reference.md#general--updates-appearance-pro-and-the-system-check)

#### Appearance

Moved to [the reference page](user-guide-reference.md#appearance).

#### System check

Moved to [the reference page](user-guide-reference.md#system-check).

#### Version and updates

Moved to [the reference page](user-guide-reference.md#version-and-updates).

- <a id="the-browser-install--updates-are-applied-in-place"></a>[The browser install — updates are applied in place](user-guide-reference.md#the-browser-install--updates-are-applied-in-place)
- <a id="the-windows-app--it-updates-itself"></a>[The Windows app — it updates itself](user-guide-reference.md#the-windows-app--it-updates-itself)
- <a id="the-mac-app--it-updates-itself"></a>[The Mac app — it updates itself](user-guide-reference.md#the-mac-app--it-updates-itself)

#### Going back to an earlier version

Moved to [the reference page](user-guide-reference.md#going-back-to-an-earlier-version).

- <a id="ai-model--keys--your-keys-your-model-what-it-costs"></a>[AI model & keys — your keys, your model, what it costs](user-guide-reference.md#ai-model--keys--your-keys-your-model-what-it-costs)

#### Providers — your keys

Moved to [the reference page](user-guide-reference.md#providers--your-keys).

#### Your AI model

Moved to [the reference page](user-guide-reference.md#your-ai-model).

- <a id="ask--what-an-answer-costs"></a>[Ask — what an answer costs](user-guide-reference.md#ask--what-an-answer-costs)

<a id="all-models-pro"></a>
#### All models and spending limits

Moved to [the reference page](user-guide-reference.md#all-models-pro).

- <a id="if-a-model-gets-retired-underneath-you"></a>[If a model gets retired underneath you](user-guide-reference.md#if-a-model-gets-retired-underneath-you)
- <a id="when-the-build-model-is-no-longer-offered-at-all"></a>[When the build model is no longer offered at all](user-guide-reference.md#when-the-build-model-is-no-longer-offered-at-all)

<a id="spending-limits-pro"></a>
#### Spending limits

Moved to [the reference page](user-guide-reference.md#spending-limits-pro).

### Knowledge folder — where your domains live

Moved to [the reference page](user-guide-reference.md#knowledge-folder--where-your-domains-live).

#### Pick the folder that CONTAINS your domains

Moved to [the reference page](user-guide-reference.md#pick-the-folder-that-contains-your-domains).

#### Two installs, one knowledge folder

Moved to [the reference page](user-guide-reference.md#two-installs-one-knowledge-folder).

- <a id="agents--moved-to-setup"></a>[Agents — moved to Setup](user-guide-reference.md#agents--moved-to-setup)

#### Default domain for writes

Moved to [the reference page](user-guide-reference.md#default-domain-for-writes).

- <a id="the-tool-map--what-your-agents-used"></a>[The tool map — what your agents used](user-guide-reference.md#the-tool-map--what-your-agents-used)

### Trash

Moved to [the reference page](user-guide-reference.md#trash).

---

## 16b. Choosing your AI model

Moved to [the reference page](user-guide-reference.md#16b-choosing-your-ai-model).

- <a id="two-jobs-two-choices"></a>[Two jobs, two choices](user-guide-reference.md#two-jobs-two-choices)
- <a id="every-answer-says-who-wrote-it-and-what-it-cost"></a>[Every answer says who wrote it and what it cost](user-guide-reference.md#every-answer-says-who-wrote-it-and-what-it-cost)
- <a id="picking-pinning-and-following-the-default"></a>[Picking, pinning, and following the default](user-guide-reference.md#picking-pinning-and-following-the-default)
- <a id="why-you-cant-change-the-model-during-an-add"></a>[Why you can't change the model during an add](user-guide-reference.md#why-you-cant-change-the-model-during-an-add)
- <a id="the-honest-limits--what-we-have-measured-and-what-we-have-not"></a>[The honest limits — what we have measured, and what we have not](user-guide-reference.md#the-honest-limits--what-we-have-measured-and-what-we-have-not)
- <a id="why-these-models--the-selection-criteria"></a>[Why these models — the selection criteria](user-guide-reference.md#why-these-models--the-selection-criteria)

### What a model row tells you

Moved to [the reference page](user-guide-reference.md#what-a-model-row-tells-you).

- <a id="why-some-models-are-flagged"></a>[Why some models are flagged](user-guide-reference.md#why-some-models-are-flagged)

### OpenRouter — one key, two lanes, and a model list you refresh

Moved to [the reference page](user-guide-reference.md#openrouter--one-key-two-lanes-and-a-model-list-you-refresh).

- <a id="the-measured-models-and-which-to-pick"></a>[The measured models, and which to pick](user-guide-reference.md#the-measured-models-and-which-to-pick)
- <a id="what-each-model-did-on-real-sources-7-nov-2026"></a>[What each model did on real sources (7 Nov 2026)](user-guide-reference.md#what-each-model-did-on-real-sources-7-nov-2026)
- <a id="facts-captured-on-a-large-wiki-7-nov-2026"></a>[Facts captured on a large wiki (7 Nov 2026)](user-guide-reference.md#facts-captured-on-a-large-wiki-7-nov-2026)

#### Test a model on your own wiki

Moved to [the reference page](user-guide-reference.md#test-a-model-on-your-own-wiki).

- <a id="what-is-refused-automatically-before-anyone-measures-anything"></a>[What is refused automatically, before anyone measures anything](user-guide-reference.md#what-is-refused-automatically-before-anyone-measures-anything)
- <a id="refreshing-the-model-list"></a>[Refreshing the model list](user-guide-reference.md#refreshing-the-model-list)

#### Free models — real, useful, and not unlimited

Moved to [the reference page](user-guide-reference.md#free-models--real-useful-and-not-unlimited).

- <a id="free-models-and-privacy--an-open-question-honestly"></a>[Free models and privacy — an open question, honestly](user-guide-reference.md#free-models-and-privacy--an-open-question-honestly)
- <a id="the-two-promotional-prices"></a>[The two promotional prices](user-guide-reference.md#the-two-promotional-prices)
- <a id="cost-honestly"></a>[Cost, honestly](user-guide-reference.md#cost-honestly)
- <a id="what-isnt-available"></a>[What isn't available](user-guide-reference.md#what-isnt-available)
- <a id="if-you-just-want-a-recommendation"></a>[If you just want a recommendation](user-guide-reference.md#if-you-just-want-a-recommendation)

---

## 17. Wiki health

Moved to [the reference page](user-guide-reference.md#17-wiki-health).

- <a id="the-one-list"></a>[The one list](user-guide-reference.md#the-one-list)
- <a id="what-it-checks"></a>[What it checks](user-guide-reference.md#what-it-checks)
- <a id="what-a-press-does"></a>[What a press does](user-guide-reference.md#what-a-press-does)

### The AI help lane

Moved to [the reference page](user-guide-reference.md#the-ai-help-lane).

- <a id="summary-link-lists-v3840"></a>[Summary link lists (v3.84.0)](user-guide-reference.md#summary-link-lists-v3840)

### Index gaps and Rebuild index (v3.83.0)

Moved to [the reference page](user-guide-reference.md#index-gaps-and-rebuild-index-v3830).

- <a id="how-to-use-it-step-by-step"></a>[How to use it (step by step)](user-guide-reference.md#how-to-use-it-step-by-step)
- <a id="when-to-run-it"></a>[When to run it](user-guide-reference.md#when-to-run-it)
- <a id="hyphen-variants--when-and-how-v301-beta3"></a>[Hyphen variants — when and how (v3.0.1-beta.3+)](user-guide-reference.md#hyphen-variants--when-and-how-v301-beta3)
- <a id="what-a-merged-page-looks-like"></a>[What a merged page looks like](user-guide-reference.md#what-a-merged-page-looks-like)

#### Which links a merge repoints

Moved to [the reference page](user-guide-reference.md#which-links-a-merge-repoints).

- <a id="semantic-duplicates-v245"></a>[Semantic duplicates (v2.4.5+)](user-guide-reference.md#semantic-duplicates-v245)
- <a id="persistent-dismissals-v251"></a>[Persistent dismissals (v2.5.1+)](user-guide-reference.md#persistent-dismissals-v251)

---

## 18. Troubleshooting

Moved to [the reference page](user-guide-reference.md#18-troubleshooting).

- <a id="reading-an-error-message-v3992"></a>[Reading an error message *(v3.99.2)*](user-guide-reference.md#reading-an-error-message-v3992)

### Mac app

Moved to [the reference page](user-guide-reference.md#mac-app).

### Everything else

Moved to [the reference page](user-guide-reference.md#everything-else).


<a id="every-section-is-the-same-shape"></a><a id="the-page-is-four-numbered-steps"></a><a id="1--connect-a-provider"></a><a id="2--your-ai-model"></a><a id="3--chat"></a><a id="4--all-models"></a><a id="health--scan-limits"></a><a id="knowledge-base-folder"></a><a id="mcp-bridge--connect-a-client"></a><a id="default-domain-for-mcp-writes"></a><a id="ai-jobs-and-the-one-model-v3670"></a><a id="the-principle-two-jobs-not-one-setting-with-two-halves"></a><a id="why-a-sticky-ask-choice-is-safe--every-answer-names-the-model-that-produced-it"></a><a id="what-that-small-dollar-figure-next-to-the-model-name-means"></a><a id="rows-are-short-by-default-now-and-the-note-is-one-click-away"></a><a id="why-two-standards--and-why-it-is-not-fussiness"></a><a id="can-the-app-just-test-a-model-for-you-now-mostly-yes--on-your-own-wiki"></a><a id="what-the-test-panel-tells-you-while-it-runs"></a><a id="whats-checked-automatically-and-what-a-human-measures"></a><a id="where-the-key-is-stored"></a><a id="one-thing-that-no-longer-applies-the-old-interface"></a>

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
| **Shared Brain**: **Send** | Projects, Tasks, the menu bar icon |
| **Verify AI connection** (about $0.0001) | The **MCP**: your agent's own plan pays for your agent |

**Every paid action shows its price before you press**, on its button or in the question it asks, and afterwards what it really cost.

### What a press protects, and what it does not

A press in The Curator protects you against foreign web pages, against mistakes and against eager helpers: another web page cannot press for you, and you see what will happen first. It does **not** protect against a program, or an agent with a terminal, on the same computer. Such a program runs as you: it can do what you can do, also without the app. So do not let a press alone guard what costs money, becomes public or merges a pull request. Set a spending limit at your AI provider, on the provider's own page, give a GitHub token only the rights it needs, and give a terminal only to an agent you trust with this computer.

### What is sent to your AI provider

Only the provider whose model you use gets anything, and only when you start one of these:

| You | What goes out |
|---|---|
| Add a source | Its text (at most 80,000 characters), the domain's `CLAUDE.md`, its page list and page names, and, for a source full of figures, short parts of the pages it updates. The file itself stays here |
| Ask | Your question, the last 20 messages, the pages it reads (at most 50), the titles or short cards of the others, and a pinned project's context |
| Save to wiki | The conversation, and the names of your pages |
| **Suggest links** · **Find targets** | The opening of each page, or the text around each link, and the names of your pages |
| **Compare pairs** | The first 500 characters of both pages |
| Shared Brain **Send** | The pages you send, to write their summaries |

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
- **Models that think** bill the thinking as output. Since v4.22.0 the estimates for a thinking model hold room for it, so a range can be higher than before.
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
8. Afterwards tell me to open Setup › Agents in The Curator to connect my agent harnesses.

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
