# The Curator — Documentation

New here? Read the [glossary](glossary.md) first: it gives the word the app shows for each thing, and the words it retired. Install guides are in [install.md](install.md).

## What is The Curator?

**The Curator is the context engine.** It builds and keeps the context your work runs on — what you
have read, where the work stands, and the documents a project is built against — as plain markdown
files on your own computer. Any editor opens them, your own private GitHub repo backs up them, and any
local MCP client reads and writes them.

That matters because the alternatives do not work that way. Claude Projects, ChatGPT Projects and
Cursor rules each hold your accumulated context inside one vendor's product, and you leave it
behind on the day you switch tools, models or computers. There is nothing here to leave behind:
the files *are* the product, and the app is a convenience over them.

### The three kinds of context

| Kind | What it holds | How it changes | Where it lives |
|---|---|---|---|
| **Compounded knowledge** | The wiki — entities, concepts, summaries, cross-linked | **Accumulates**: a new source updates existing pages rather than duplicating them | `domains/<d>/wiki/` |
| **Volatile state** | The brief, the handoff, the journal — where a piece of work stands | **Supersedes**: each save replaces the last, so a resolved blocker cannot come back | `domains/<d>/state/<project>/` |
| **Foundations** *(v3.59.0)* | Foundations — a project's architecture, decisions, conventions and roadmap, held verbatim | **Replaced whole** — never merged, never paraphrased, never summarised by a model. Mirrored byte-for-byte from a repository, or written by an agent you asked | `domains/<d>/state/<project>/foundations/` |

Knowledge accumulates, state supersedes, a foundation is replaced whole and read verbatim
— [the decision table](working-state.md#1-the-problem-it-solves) says which is which, and
[the foundations tier](working-state.md#the-foundations-tier--foundations-that-travel)
covers the third row end to end.

### The three layers

> **Your brain → your team's brain → your agents' brain.**

| Layer | What it holds | Behaviour | Where it lives |
|---|---|---|---|
| **1. Your brain** | Knowledge you have read and understood — entities, concepts, summaries, cross-linked | **Accumulates**: a new source updates existing pages rather than duplicating them | `domains/<d>/wiki/` |
| **2. Your team's brain** | The same, built collectively by a group, team or research group. Opt-in; your other domains never leave your computer | **Accumulates**, collectively | `domains/shared-<slug>/wiki/` (read-only copy) |
| **3. Your agents' brain** | Where the work stands: what is settled, what to do next, what was tried and ruled out — and the project's foundations | **Supersedes** for the handoff; a foundation is **replaced whole** | `domains/<d>/state/` |

The three kinds above are *what* is carried; these three layers are *who reads it*. One format,
one owner. Layers 1 and 2 are built by *adding* sources — that is the means, not the point.
Layer 3 is written by an agent over MCP and read back by the next session, on any tool and any
computer.

**The boundary between layers 1–2 and layer 3 is worth learning before you use it.** Knowledge
accumulates; state supersedes. Durable material put into state is overwritten by the next save,
and nothing warns you — from the store's point of view, overwriting is correct. The decision
table lives in [working-state.md](working-state.md#1-the-problem-it-solves).

### Three honest boundaries

- **The MCP server is a stdio child process.** It works with any MCP client that can spawn a
  local program — Claude Code, Claude Desktop, Cursor, and other MCP-capable agents — and it does
  not need the web app running. A browser-only assistant cannot reach it. The limit is the
  transport, not the vendor.
- **The skills are portable in content; activation is per harness.** Their text is ordinary prose
  and works anywhere you can paste it; what differs is how they *switch on*, and that difference
  belongs to the host rather than to a vendor — measured, opencode loaded `curator-continuity`
  natively and ran it first in **4 of 4** runs, while Claude Code headless saved in **0 of 4** runs
  on the skill alone, never activating it. Reading working state over MCP is pure protocol and
  works anywhere; saving is a discipline the agent has to be given, and an installed skill only
  gives it if the harness reaches for the skill. The portable fix is prose, not a file format:
  **Setup** puts the block in the file your harness loads — `CLAUDE.md` or `AGENTS.md` — after a preview (or your agent does it from one prompt)
  ([the measurement and its limits](working-state.md#activation-put-the-discipline-where-the-harness-cannot-skip-it)).
- **Capture is advisory.** Nothing forces a save at the end of a session; the skill layer and that
  block prompt for one. A missed save means the next read returns the **previous** state — stale,
  never corrupted. The standing project brief is yours: you write it, in a text editor or in the
  app, and an agent writes it only when you tell it to — and it is stamped as agent-authored when
  it does.

### The insight behind layer 1

From researcher Andrej Karpathy and educator Nick Spisak: **one general-purpose brain that covers everything ends up good at nothing.** Instead, you maintain focused wikis per domain — one for AI/Tech, one for Business, one for Personal Growth. Each one is a specialist. Each one compounds in value with every source you add.

### What you can do with it

- **Add** any PDF, Markdown or text file — an article, a note, a transcript — the AI reads it and automatically writes interlinked wiki pages: summaries, entity pages (people, tools, companies), and concept pages (ideas, frameworks, techniques)
- **Ask** with your brain in a full multi-turn conversation — ask follow-up questions, connect ideas across sources, and get cited answers from your own wiki. Answers stream in as the model writes them rather than landing all at once, and on OpenRouter you can watch a reasoning model think first. Conversations are saved and survive server restarts
- **Explore** your knowledge visually as an interactive graph in Obsidian — see how ideas, people, and tools connect across everything you've read
- **Carry your work forward** — an agent saves the handoff at the end of a session and reads it at the start of the next one, across sessions, agents, models, harnesses and computers, along with the project's foundations. An optional icon in the menu bar or tray (off by default) shows what needs you, who is working where and when your other computers and people were last heard from
- **Backup** your entire wiki, conversation history and working state across computers using a free private GitHub repository — one 3-minute setup, then a single **Back up now** button (with Send only / Get only alongside it) for daily use
- **Build** a personal library that gets smarter over time — the more you add, the richer the connections

---

## Start here

**Official website:** [mycurator.xyz](https://mycurator.xyz) — the one-page overview with an AI
assistant that answers questions about The Curator from this documentation.

**Product video:** [2 minutes on YouTube](https://youtu.be/1QUIppY80x8).

**Want the whole picture first — or handing this to an AI agent?** Read the
[Product Overview](product-overview.md). One document covering every capability, what each one
is for, the scenarios it serves, where the project stands, and an explicit account of what it
does *not* do. It describes capability rather than implementation, so it is also the file to
paste into an assistant that needs to understand The Curator before it helps you with it.

**New to the project?** Read the [User Guide](user-guide.md) — it covers everything from installation to Ask, back up, and Obsidian, written in plain language for non-technical users.

**Want to back up across computers?** Read the [Backup Guide](sync.md) — a 3-minute setup connects your knowledge to a private GitHub repository. Prefer to let an AI agent do it? See [Set up back up with a coding agent](sync-via-coding-agent.md).

**Several AI agents, several computers, or several people on one project?** Read [One project, several AI agents](multi-harness-guide.md): a
quick start, the three situations step by step, words to copy, and what to do when something is wrong.

**Want to know how the context of a project is stored?** Read [Working state](working-state.md) — layer 3. Point your agent at a domain over MCP and the handoff survives a change of session, agent, model, harness or computer. Since v3.59.0 the same one call also hands it the project's foundations: [the foundations tier](working-state.md#the-foundations-tier--foundations-that-travel), or [the plain-language version](user-guide.md#foundations--the-files-that-travel-with-a-project) in the user guide. Start with the [MCP guide](mcp-user-guide.md) to install the MCP server.

**Not sure your agent is actually saving anything?** Read
[Making capture real](user-guide.md#13c-making-capture-real--the-command-the-hooks-and-the-meter) —
v3.63.0's answer to the gap §13b measures. It covers the `my-curator` command (the same store, from
a shell, with the app closed), the per-harness hooks and what each harness can and cannot carry, and
the capture meter that says how many recent sessions started with the context and how many saved
before stopping. The per-harness reach is **measured per harness, and unmeasured is
labelled unmeasured**: as of v3.64.0 exactly **one** row carries a real result (Claude Code,
2026-09-20 — the session-start hook reached the agent in 4 of 4 runs, and the stop hook never fired
at all in headless mode), and the other thirteen still read *not measured*.

**Writing a tool that reads or writes this format?** The on-disk contract is published:
[`spec/working-state-v1.md`](spec/working-state-v1.md), versioned `working-state/1` — the layout,
the machine-name rule and the merge hazard it prevents, the section grammar, the journal line, the
foundations manifest, the budgets and the bootstrap. A suite parses it against the live constants on
every test run, so it cannot quietly drift from the code.

**Want to contribute to a shared wiki with your group or team?** Start with the [Shared Brain User Guide](shared-brain-user-guide.md) — step-by-step setup for members and admins. `v3.0.0-beta+`, opt-in beta feature. Each member keeps a private brain; only opted-in domains push to the shared repo. The [architecture doc](shared-brain.md) covers what's happening under the hood; [admin operations](shared-brain-admin.md) cover ongoing duties; [compliance reference](shared-brain-compliance.md) covers GDPR/IP/EU residency.

**Just want to install it?** Download the app: [Windows](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe) · [Mac with Apple chip](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg) · [Mac with Intel chip](https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg) (the newest version, from v4.1.0 on). The three steps for each are at the top of [windows-app.md](windows-app.md) and [mac-app.md](mac-app.md).

**On Windows?** Use [the Windows app](windows-app.md) (recommended: one `.exe`, its own window, it updates itself and carries its own git) or [the one-line browser installer](install-windows.md).

**On a Mac?** There are two shapes and [Mac App Setup](mac-app.md) covers both: a **downloadable `.dmg` application** (Apple Silicon or Intel — it carries its own runtime, needs no Terminal, and **installs its own updates**), and the **Dock launcher** the one-line installer builds around a checkout. Neither is deprecated. The first start has a few extra screens ([screen by screen](mac-app.md#first-start-screen-by-screen)); updates it installs for itself do not. Every packaging decision — and, for each, whether code exists yet — is in [the decision record](desktop-app-decisions.md), including [what moving an existing wiki costs you](desktop-app-decisions.md#4-migration-for-existing-users) (short answer: nothing is copied or converted; you re-paste your API key, and you point the app at the folder that *contains* your domains).

---

## All documents

The user documentation is grouped by layer, so you can enter at whichever one you came for. The
first group applies to all three.

**Everything — setup and the ground you stand on**

| Document | What's inside |
|----------|---------------|
| [product-overview.md](product-overview.md) | **The whole product in one document** — the three layers, every capability and what it is for, the memory layer, the menu bar icon, named scenarios, where the project stands, and an explicit "what this is not". Capability-level, no implementation; written to be handed to a person *or* a model |
| [user-guide.md](user-guide.md) | The master guide: setup, add, Ask, Obsidian, back up, daily workflow, troubleshooting. Its first page has a table "I want to ... → go here" |
| [user-guide-reference.md](user-guide-reference.md) | User guide reference: the adding report, Settings, choosing a model, Wiki health, Troubleshooting |
| [user-guide-phone.md](user-guide-phone.md) | Your brain on your phone (Claude & ChatGPT), step by step |
| [user-guide-whats-new.md](user-guide-whats-new.md) | What was new in v4.20.0 and v4.21.0, step by step |
| [use-cases.md](use-cases.md) | Detailed workflows for every user profile, including coding continuity across sessions and tools |
| [domains.md](domains.md) | Domains end-to-end — managing them, the CLAUDE.md schema, siloing model, custom templates. A domain is the container all three layers live in |
| [sync.md](sync.md) | Backup — GitHub backup of your wiki, conversation history and working state across your own computers (wizard, the GitHub token, troubleshooting) |
| [sync-via-coding-agent.md](sync-via-coding-agent.md) | Set up back up automatically with a coding agent (Claude Code, Cursor, opencode…) — one copy-paste prompt |
| [errors.md](errors.md) | Every error message's code, its exact sentence, what it means and what to do; how to read the "Technical detail (for support)" line. Generated from the app's own sentences (v3.99.2) |
| [system-check.md](system-check.md) | Settings → General → System check — confirm the app setup (API key, knowledge folder, credential permissions, back up) + an optional AI system check |
| [mac-app.md](mac-app.md) | Both Mac shapes: the downloadable `.dmg` app (the first start, screen by screen; how it downloads and installs its own updates, and the optional menu bar icon) and the AppleScript Dock launcher the one-line installer builds — plus what moving between them costs you |
| [windows-app.md](windows-app.md) | The Windows app: installing it, screen by screen (the browser that holds the download back, the blue screen, no **Run anyway** button), where your notes, keys and settings live, how it updates itself, the tray icon, one-click Claude Desktop, Backup's bundled git, folders on Windows, uninstalling, coexisting with the browser install, and third-party notices |
| [install-windows.md](install-windows.md) | A one-page handout: the choice between the Windows app and the one-line browser installer, then the browser installer's three steps |

**Layer 1 — your brain** (the personal wiki; knowledge accumulates)

| Document | What's inside |
|----------|---------------|
| [ai-health.md](ai-health.md) | AI-assisted Health — broken-link rescue, orphan rescue, semantic-duplicate detection, persistent dismissals |
| [mcp-user-guide.md](mcp-user-guide.md) | My Curator MCP — expose the wiki *and* the working state to any local MCP client (Claude Code, Claude Desktop, Cursor) for frontier-model research and write-back; on a Mac, **Setup** connects the Claude app, Claude Code, Codex, Antigravity and OpenCode |

**Layer 2 — your team's brain** (Shared Brain; opt-in, `v3.0.0-beta+`)

| Document | What's inside |
|----------|---------------|
| [shared-brain-user-guide.md](shared-brain-user-guide.md) | **Start here** — step-by-step setup for members AND admins, daily workflow, troubleshooting |
| [shared-brain.md](shared-brain.md) | Concept, architecture, engineering decisions, v3.x+ roadmap |
| [shared-brain-admin.md](shared-brain-admin.md) | Advanced admin operations (combine cadence, revocation, member management) |
| [shared-brain-compliance.md](shared-brain-compliance.md) | GDPR / IP / data residency reference for orgs evaluating deployment |
| [shared-brain-monetization.md](shared-brain-monetization.md) | Monetizing access (paid subscriptions, knowledge products, tiered access for independent experts and organisations) |

**Layer 3 — your agents' brain** (working state; state supersedes)

| Document | What's inside |
|----------|---------------|
| [multi-harness-guide.md](multi-harness-guide.md) | **Start here.** One project with several agent harnesses, on several computers, or with other people (Team projects, v4.19.0): quick start, an example day, plan limits, words to copy, troubleshooting, what has and has not been tested |
| [multi-harness-architecture.md](multi-harness-architecture.md) | For developers: the same subject from the inside. What lives where, how it travels, who may write it, and the decisions |
| [working-state.md](working-state.md) | Carry build context across sessions, agents, models, harnesses and computers through MCP. What the store holds, why state supersedes while knowledge accumulates, **the foundations tier — foundations that travel with a project, copied from a repository or written on your instruction**, how to treat what comes back, the two read surfaces (the in-app view and the menu bar or tray icon), and what is deliberately not built |
| [project-brief-template.md](project-brief-template.md) | A copyable `state/project.md` — the brief you write by hand. Carries the `## Operating directives` convention, the capability-fallback pattern, and the limit on what a directive may ask for |

**For developers**

| Document | What's inside |
|----------|---------------|
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | Developer setup, running the tests (`npm test` / `npm run test:live`), adding a test, cutting a release |
| [dev/](dev/README.md) | The development guide's full text — decisions (product/UI, wiki pipeline, agents), the wiki pipeline reference, the directory map, operations and the release index — moved out of the auto-loaded `CLAUDE.md` **verbatim** so the auto-loaded file stays small |
| [../CHANGELOG-ARCHIVE.md](../CHANGELOG-ARCHIVE.md) | **This project's memory.** Every release row older than the newest three, moved out of `CLAUDE.md` **byte-for-byte** — the measurements, traps and "KNOWN AND UNFIXED" items that explain why the code is shaped the way it is. `CLAUDE.md` keeps the newest three in full plus a one-line index of every entry here, in [dev/release-index.md](dev/release-index.md). Read the full row before changing anything with a history. It lives at the repo **root**, not in `docs/`, and that is load-bearing — the preserved rows carry root-relative links; see the note at the top of the file |
| [roadmap-chat-modes.md](roadmap-chat-modes.md) | Design context for Ask Modes 3 (**Dictate**) and 4 (**Curate**) — **designed but never built**. Nothing in it describes shipped behaviour; read it before implementing either mode |
| [roadmap-context-engine.md](roadmap-context-engine.md) | The v3.61.0 → v3.65.0 roadmap for the context engine (foundations, working state, Shared Brain awareness), **and the v3.64.0 website-and-docs narrative** — a status table per row (`built` / `in flight` / `designed` / `planned`), not a description of what has shipped. Its v3.64.0 section opens with what that release actually shipped, with numbers, and what moved to v3.65.0. Read it before proposing anything in this area, and check the row's own status before trusting it |
| [roadmap-menubar-widget.md](roadmap-menubar-widget.md) | The design pass behind the menu bar icon of v3.35.0 to v4.18.1. **Superseded in v4.19.0** by three answers on one level (what needs you, who is working where, last heard from); kept as design history |
| [roadmap-automatic-sync.md](roadmap-automatic-sync.md) | Whether Backup should run by itself. **Researched, not built** — automatic push is structurally incapable of destroying a local file, automatic pull is not, so the recommendation is opt-in push with pull left as a decision. Read it before proposing any background back up |
| [ingestion-pipeline.md](ingestion-pipeline.md) | **The technical deep dive on the most critical code path in The Curator** — every stage, every safeguard, the quality contract, Mermaid diagrams. Read this before debugging or extending the adding code. |
| [architecture.md](architecture.md) | System design, data flow, module reference |
| [desktop-app-decisions.md](desktop-app-decisions.md) | **The native Mac app — decisions, not features.** One codebase / two shells, why `desktop/` gets its own manifest, why the first DMG turns `asar` off, the release gate, what migrates and what deliberately does not, and the MCP launcher. Also why `electron-updater` cannot be the update mechanism while the app is ad-hoc signed. Every entry carries its reasoning, its evidence, and a status saying whether code exists for it yet. Read it before proposing anything about packaging |
| [chat-streaming.md](chat-streaming.md) | How a conversation turn streams from the provider to the screen — the frame format, how reasoning is kept out of the answer, and why a streamed attempt is never retried or handed to a fallback model |
| [api-reference.md](api-reference.md) | REST API reference — the endpoints an integrator is most likely to need. Not exhaustive, so treat the routers under [`src/routes/`](../src/routes/) as the authoritative list — though the coverage is wide, and the `/api/sync/*` family this line once named as missing has had its own section since |
| [model-lifecycle.md](model-lifecycle.md) | Provider/model fallback policy and what happens when a model is retired |
| [design-system-text-ramp-patch.md](design-system-text-ramp-patch.md) | **The one place `tokens/color.css` intentionally differs from the shipped design-system bundle**, and the diff to apply to the bundle so the two re-converge. Six values: the three dim text rungs, per theme. Carries the before/after contrast measurements and the reason `--text-faint` is deliberately left under the text floor. Read it before "fixing" those tokens back to match the bundle |
| [design-system-source.md](design-system-source.md) | Where the design-system MASTER lives (outside this repo), what the gitignored `the_curator_design_system/` read-only copy is for, and the deliberate divergences — the v3.25.0 text ramp, and the checkbox border that fails 3:1 as the bundle specifies it |
| [audits/](audits/) | Historical audit reports per release (snapshots of the codebase quality at each version) |
| [audits/2026-09-02-six-area-review.md](audits/2026-09-02-six-area-review.md) | **The current audit of record.** Six-area review at v3.39.0 — framework, features, native macOS UI, skills, documentation, README — plus the release plan and the decisions taken from it |

---

## Quick start (experienced users)

```bash
# 1. Clone and install
git clone https://github.com/talirezun/the-curator.git
cd the-curator
npm install

# 2. Create .env and add an AI provider key
cp .env.example .env
# Open .env and set ONE of:
#   GEMINI_API_KEY=your_key_here
#   ANTHROPIC_API_KEY=your_key_here
#   OPENROUTER_API_KEY=your_key_here

# 3. Start
node src/server.js

# 4. Open the app
# Go to http://localhost:3333 in your browser
```

Any one of the three is enough — all three can build your knowledge. Get a free Gemini key at [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey), an Anthropic key at [console.anthropic.com](https://console.anthropic.com), or an OpenRouter key at [openrouter.ai/keys](https://openrouter.ai/keys). `.env` is a developer fallback; the ordinary route is to paste the key into Settings once the app is running, which stores it in `.curator-config.json` instead. Saving a key makes that provider the active one **only when nothing is active yet** — on the first key of a fresh install. After that the key is saved and the lane that builds your knowledge does not move; choosing the build model in Settings is what moves it, so pasting a second key never silently changes what you are billed for (v3.45.0). See [user-guide.md](user-guide.md#19-api-keys-cost--free-tier) and [model-lifecycle.md](model-lifecycle.md).

To back up across computers, click **Backup** in the app's left rail (bottom) and fill in the Connect card. See [sync.md](sync.md) for details.
