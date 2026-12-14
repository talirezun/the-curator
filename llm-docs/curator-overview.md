# The Curator — what it is, what it costs, and what it does not do

## What is The Curator?

**The Curator is a multi-harness context engine.** One person often works with several AI agent harnesses (Claude Code, the Claude app, Codex, Antigravity, OpenCode, Cursor) on one project, and on more than one computer. Each harness keeps its own memory, so the next session, model or computer starts from zero. The Curator is the shared context layer under all of them: every agent reads the same project brief, foundations and newest handoff when a session starts, and saves where the work stands when it stops; since version 4.18.0 one agent can also plan the work as Tasks that the others build. Everything is plain markdown on your own computer and in your own private GitHub repository, with no service, account or database in between. That niche, one context under many harnesses and computers that you own as files, is what sets it apart.

It has three brains in one knowledge folder, and you can use any of them on its own: **Your brain** (a wiki built from what you read), **Team's brain** (the same wiki written with a team, called Shared Brain) and **Agents' brain** (each project's brief, foundations, handoffs and Tasks).

Your brain works like this. You drop in the things you read — PDFs, Markdown and text files: articles, notes, transcripts — and it turns them into a connected personal wiki: a page for every person, tool and idea worth one, all linked to each other. It keeps hard data too: since v3.98.0 a document full of figures, code names or tables (pricing, budgets, plans, results, contracts, architecture documents, specs) keeps them exactly as written, so a brain can hold how a company or product evolved over years, not only ideas from articles.

Every new source updates the pages that already exist instead of adding another copy, so the wiki gets better the more you feed it. You can ask it questions in ordinary language and get answers that point at the pages they came from.

All of it lives on your own computer as plain markdown text files you can open, edit and back up yourself. There is no account with the project, no database, no proprietary format and no export step — the files are already the deliverable. Any text editor opens them. Obsidian renders them as a visual graph.

The software is free and open source. The only thing you pay for is an API key with an AI provider you choose yourself.

A typical source becomes about 18 to 20 interlinked pages: one summary page for the source, plus entity pages (people, tools, companies, datasets) and concept pages (ideas, techniques, principles). That figure is the model's, not a constant — across the measured model catalogue the same document produces between 5 and 27 pages, and the app prints the figure for whichever model you pick.

## What are the three kinds of context?

Everything The Curator holds for you is one of three kinds. They are all plain markdown in the same folder, and they behave completely differently when something is written to them.

| Kind | What it holds | How it changes |
|---|---|---|
| Compounded knowledge — the wiki | Entities, concepts and summaries, cross-linked into a graph | Accumulates: a new source updates existing pages instead of duplicating them |
| Volatile state — the brief, the handoff, the journal | Where a piece of work stands, per project | Supersedes: each save replaces the last, so a resolved blocker cannot come back |
| Foundations — foundations, added in version 3.59.0 | A project's architecture, decisions, conventions and roadmap, held verbatim | Replaced whole: never merged, never paraphrased, never summarised by a model. Since v3.69.0 one project can mix documents written here, copied in, and copied byte-for-byte from up to 8 folders and code repositories at once |

**Knowledge accumulates, state supersedes, a foundation is replaced whole and read verbatim.** That is the rule to learn before using it. Put something durable into working state and the next save removes it, and nothing warns you — from the store's point of view, overwriting is correct.

An architecture document can go either way: added into a domain it becomes wiki pages that compound with later sources; added to a project's Foundations it is kept verbatim for agents. Both are valid.

The three kinds are what is carried. The three layers below are who reads it.

## What are the three layers, and what is the one rule?

The Curator holds three layers of the same idea, in one format, with one owner: your brain, then your team's brain, then your agents' brain.

| Layer | What it holds | How it behaves |
|---|---|---|
| 1. Your brain — a personal wiki per domain | What you have read and understood: entities, concepts and summaries, cross-linked into a graph | Knowledge accumulates — a new source updates existing pages instead of duplicating them |
| 2. Your team's brain — Shared Brain, opt-in | The same, built collectively by a group, team or research group, one opted-in domain at a time; your other domains never leave your computer | Knowledge accumulates, collectively |
| 3. Your agents' brain — working state | Where the work stands, per project: what is settled, what to do next, what was already tried and ruled out — and that project's foundations | State supersedes; a foundation is replaced whole |

All three live inside the same container, called a domain, so they share one folder, one back up, one backup, one editor and one bridge to your agents.

## Why does The Curator exist?

Claude Projects, ChatGPT Projects and Cursor rules each hold your accumulated context inside one vendor's product, and you leave it behind on the day you switch tools — or switch models, or switch computers.

The Curator's answer is structural rather than clever: there is no proprietary store to leave behind. Your knowledge is plain markdown in a folder you chose. Your back up is your own private GitHub repository, with no service of the project's anywhere in the picture. The bridge to AI assistants is MCP, a protocol spoken by any local MCP client, rather than an integration with one vendor. The files are the product; the app is a convenience over them.

It is built on the Karpathy llm-wiki concept: instead of one giant notebook where everything gets lost, you keep dedicated, compounding wikis per domain.

## How is this different from RAG or a search over my documents?

Most AI-over-your-documents products use retrieval (RAG): the model scans raw files, pulls back chunks at query time, answers, and forgets. It rediscovers your material from scratch on every question. Nothing compounds.

The Curator compiles instead. When you add a source, a model reads it once and writes persistent pages, then every later add updates those same pages and inserts cross-links in both directions. There is no vector database, no embeddings and no index to rebuild — the `[[wikilink]]` graph is the structure, and it stays human-readable.

| | Retrieval (RAG) | The Curator (compiled) |
|---|---|---|
| What is stored | Raw chunks plus an index | Written pages, cross-linked |
| When work happens | At query time, every time | At add time, once |
| What accumulates | Nothing — the index grows, the understanding does not | The pages themselves: a second source about the same person deepens that person's page |
| The structure | Similarity in a vector space, rebuilt as the corpus changes | A `[[wikilink]]` graph, written by the thing that read the sources |
| What you can open | An opaque index | A markdown file you can read, edit and keep |

The tradeoff is real. The writing pass costs money and time up front, and add is where nearly all of a Curator bill goes. A model can be wrong at write time and the wrong page persists until something corrects it — which is why the app ships a maintenance surface, Health, and keeps the original source file reachable from its summary. Improving your model does not retroactively improve pages already written.

## Who is it for?

| Profile | What they use it for |
|---|---|
| Content creators — writers, podcasters, YouTubers | Turning years of reading into a fully cited script or outline instead of facing a blank page |
| Researchers and academics | Batch-loading 20 or more PDFs, hunting the gaps between methodologies, and keeping the actual measurements |
| Executives and strategists | Synthesising quarterly reports, competitor analyses and interview transcripts past their own recency bias |
| Software architects and development teams | Asking why a decision was made years ago, from added decision records, post-mortems and API specs |
| Medical and scientific researchers | Building a knowledge graph of genes, proteins, drugs and pathways across a dense literature corpus |
| Entrepreneurs and startup founders | Grounding strategy in the full history of customer interviews, investor updates and market research |
| Personal growth and self-analysis | Connecting journal entries, book highlights and therapy notes to see recurring patterns |
| Companies and teams | A company or team brain tracking plans, budgets, results and pricing year to year, and a product brain built from architecture documents, specs and decision records |
| Consultants and freelancers | Keeping proposals, rates and agreed terms, exactly as written |
| Teachers and trainers | Syllabi, schedules and the pricing of each run of a course |
| Anyone orchestrating agents across sessions, tools and computers — building code, most often, or research, design, a product | Carrying where the work stands from one session, tool, model or computer to the next |
| Educational groups, research teams, consultancies and product teams | Building one shared wiki together through Shared Brain, holding exact shared facts, without merging anyone's private notes |
| Independent experts, educators and consultancies | Selling recurring access to a curated brain they maintain |

## Which of the two things is it for me?

Most people arrive for one of two things, and both write the same markdown files. Neither is a mode you switch into.

If you **read a lot and want to keep what you read**, you want a domain: drop in PDFs, Markdown and text files, and The Curator writes a linked wiki you can Ask with, open in Obsidian, back up to your own private repository, and share with a group. Start with adding one source.

If you **work across sessions with agent harnesses**, you want a project: add the documents that project is built against, and let agents read them and save a handoff at the end of a session. The next session — any harness, any model, any computer — starts where the last one stopped. Start with creating a project and choosing where its documents come from.

These are not two products, and you do not have to pick. A book, a thesis or a research programme outlives any one session, which is the day the second becomes the first's future.

## What platforms does it run on?

| Platform | How you install it | Status |
|---|---|---|
| Mac | A downloadable application in two builds: Apple chip (https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg) and Intel chip (https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg). About 140 MB, because the app carries its own runtime | Supported |
| Mac | A one-command shell installer that fetches Node.js if needed, clones the repo, installs dependencies and builds the Dock application | Supported |
| Windows | The Windows app: a setup program (https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe, 64-bit Windows 10 or 11), installed per user with no administrator rights. It carries its own runtime and its own git, updates itself, and has an optional tray icon. Recommended | Supported, new |
| Windows | A one-line PowerShell installer that sets up its own Node.js and git, the app, and two shortcuts, each on the Desktop and in the Start menu (The Curator, Stop The Curator). No administrator rights. It runs The Curator in a browser tab | Supported |
| Linux and Mac | Manual setup: git, Node.js, current LTS recommended (18 minimum), `npm install`, then run the local server and open it in a browser at `http://localhost:3333` | Supported, and first-class — not a legacy path |

The download links give the newest version, from version 4.1.0 on. There is no Linux application; on Linux the browser install is the way in, and add, Ask, wiki, MCP, back up and Health work identically everywhere. What differs between platforms is the packaging, not the features.

The Windows app is **not code-signed yet**, so on the first install Windows shows a blue "Windows protected your PC" screen; **More info**, then **Run anyway**, lets it run. That is a signing status, not a verdict on the app.

The Mac application is **not yet notarised by Apple.** Developer enrolment is in progress. Until it completes, macOS cannot verify who built it, so the very first launch needs an explicit one-time approval through System Settings, Privacy and Security, using the **Open Anyway** button. That is a signing status, not a verdict on the app. The exception is remembered afterwards, and updates the app installs for itself never ask again. Builds from version 3.30.0 and earlier had a different and worse problem — a broken signature that made macOS call the app damaged — and the fix for those is to download version 3.31.0 or later.

## What do the Mac app and the Windows app add?

Packaging rather than capability:

- A downloadable application in its own window: a `.dmg` on a Mac, a setup `.exe` on Windows (the Dock launcher of the Mac shell installer is Mac-only).
- Self-update: the app downloads a new version, verifies it against the size and sha256 that GitHub publishes for the file, and installs it. A browser install updates its checkout in place instead.
- An icon showing what your agents have just saved without opening the app: in the menu bar on a Mac, in the notification area (tray) on Windows. It is off by default, because a fresh install has no saved working state and would have nothing to show.

The folder picker for choosing where your knowledge lives opens on macOS, Windows and Linux.

## Which AI providers does it work with?

Three, and any one of them is enough:

- **Google Gemini** — has a free tier, which is rate-limited: enough to try the product, not enough to work in it all day.
- **Anthropic** — paid only, no free tier.
- **OpenRouter** — one key onto many vendors, including one route that is free.

Local models are **not available.** Settings says so (with Pro on) in one sentence under the provider rows: a local model — Ollama, LM Studio, llama.cpp — will connect once there is a base-URL setting to point it at; it is not missing from your install, it does not exist yet. The OpenRouter connection speaks an OpenAI-compatible wire format, which is the name of a protocol and not the same thing as OpenAI support; it is groundwork for local runtimes later, not a capability today.

## How much does it cost to run?

The Curator itself is free, open-source software. The only paid component is the AI provider you connect, and only for the features that actually call a model. **Add is where nearly all of the cost goes**; Ask and AI-assisted Health cleanup are cents.

| Model | Provider | Free? | Price per 1,000,000 tokens | Note |
|---|---|---|---|---|
| Gemini 3.5 Flash Lite (`gemini-3.5-flash-lite`) | Google Gemini | Free tier available, rate-limited | $0.30 in, $2.50 out | The Gemini default since 7 November 2026, when Google stopped serving Gemini 2.5 Flash Lite ($0.10 in, $0.40 out) and 2.5 Flash to new API keys. A saved 2.5 pick moves to 3.5 Flash Lite, and a one-time note gives both prices |
| Claude Haiku 4.5 (`claude-haiku-4-5`) | Anthropic | No | $1.00 in, $5.00 out | The Anthropic default. 10 times the Gemini bill on input, 12.5 times on output |
| Claude Haiku 5.5 (`claude-haiku-5-5`) | Anthropic | No | $0.10 in, $0.50 out on a call whose prompt is up to 100,000 tokens; $0.50 in, $2.50 out on a call over it | Added 8 October 2026; can build the wiki and Ask. Each call is charged at its own rate, and cost estimates assume the higher rate for any call that could cross the line. The cheapest Anthropic model, but not the default |
| Solar Pro 4 (`upstage/solar-pro4`) | OpenRouter | No | $0.15 in, $0.60 out | The OpenRouter default (measured against a billed call on 7 November 2026) |
| MiniMax M3 (`minimax/minimax-m3:free`) | OpenRouter | Was free | Nothing | The one free model measured for building; OpenRouter withdrew the free id in September 2026, and the app now reports it as no longer offered. Other free routes remain usable for Ask |

Those are the defaults, not the only options. A hand-measured catalogue spans all three providers, and on a connected install the app names the cheapest measured model you can reach on the same screen, beside each model's price and its measured pages-per-source. Across the measured Gemini and Anthropic models the span is roughly 50 times on input and 62 times on output, so changing model rescales the table above.

An administrator running a large group's Shared Brain combine weekly is more like 10 to 20 euros a month.

The app does not rank models. Rows carry price, output ceiling, context window and what the measurement found. Two comparative labels exist: *cheapest measured*, which is a fact, and, only when an Anthropic key is saved, *Recommended for add: Haiku 5.5*. That one comes from a measurement on 7 November 2026: six real sources into a 3,400-page wiki, where Haiku 5.5 kept 88% of the facts at $0.020 a source, Gemini 3.5 Flash Lite 39% at $0.033, and 3.1 Flash Lite 28% at $0.026. Every model stays in the list. The word *verified* is never used about a model, because nine clean runs are still consistent with a meaningful failure rate.

**Since version 3.67.0, one model runs every AI job** — add, compile, wiki health, Shared Brain and reading plans — and every button that spends money shows what it will cost before it runs and what it actually cost after: "Runs on Flash Lite 2.5 · ≈6k tokens · ≈$0.0012 · Change model", then, once it has run, "Ran on Flash Lite 2.5 · 5,812 in / 640 out · $0.0008". A model with no published price still runs, and the line says so instead of guessing a figure. With no API key, the same buttons stay visible but disabled, with a link to add one. Ask keeps its own per-message model picker, separate from the one model everything else runs on.

## What costs nothing?

Reading pages, managing domains, backing up to your own GitHub repository, structural Health scans, and the MCP server itself. None of those call a model.

## Is it really vendor-neutral?

Most of it is, by construction, and the project states the gap rather than glossing it.

Neutral: your knowledge is plain markdown in a folder you chose, with no database and no proprietary format. Your working state is markdown plus an append-only log. Your back up is your own private GitHub repository. The MCP server is a stdio JSON-RPC child process that any MCP client speaks, and it runs without the web app. The models are swappable between Gemini, Anthropic and OpenRouter whenever you like.

Not yet neutral, in two places:

- **Whether an AI tool picks up the agent skills is that tool's behaviour, not the skill's and not Claude's.** The skills are portable prose with no vendor-specific logic, and a harness-neutral form is generated from the same source rather than hand-copied, so there is no second copy to drift. What varies is activation, and it varies by host rather than by vendor. Measured: opencode loaded the continuity skill natively and ran it as its first action in 4 of 4 runs, while an agent on Claude Code headless never reached for it and saved in 0 of 4. The harness-neutral fix is prose, not a file format — a short block, generated by the app, pasted into the file your agent harness already loads every session, which took Claude Code headless to 3 of 4. Four runs per arm, headless only, one task and one model: read it as a shape, not a rate.
- **Local models are not available.** Settings states it (with Pro on) as a footnote under the provider rows, not as a disabled row.

## What is Shared Brain?

Shared Brain is the second layer: a group, team or research group building one wiki together without merging personal data. It is opt-in and one domain at a time.

Each member keeps a private Curator. Only opted-in domains send AI-written summaries to a shared private GitHub repository, and the combined shared wiki comes back as a separate **read-only copy** on every member's computer, never as an editable copy. The security model has two codes: an invite code, which is metadata only, and a GitHub token, which is each member's own identity. GDPR Article 17 erasure is built in, and there are two intellectual-property modes, one aimed at groups and one at enterprises. Access can also be **sold** — experts, educators and consultancies can charge for it today, with no code changes.

It is still an **opt-in beta.** General availability is gated on a structured pilot with a real group, which has not started. Two limits are worth knowing up front: every working shared brain today stores its data in the United States, because the shipped backend can reach only one API host, and deleting a page in your own domain does not remove it from the shared wiki — that is what the erasure operation is for.

## Can it remember what my AI agent was working on?

Yes — that is the third layer, called working state, shown on the Projects page (Project context before 4.3.0). An agent writes where a piece of work stands at the end of a session over the local MCP server, and reads it back at the start of the next one, so the work survives a change of session, agent, model, tool or computer. Since version 3.59.0 the same one call also hands it the project's foundations — its architecture, decisions and conventions, kept verbatim — so an agent on a computer that has never checked the code out still starts from them.

Since version 3.63.0 there is also a command, `my-curator`, that reads and writes the same files from a shell with the app closed; hook configuration for the harnesses that have a usable hook, where a hook may only ask and never writes a handoff itself; a reading on the Project context screen saying how many recent sessions started with the context and how many saved before stopping; and a published specification of the on-disk format, so a tool that is not The Curator can read and write it. Version 3.64.0 then ran the measurement for the first time, against one harness: with the hooks installed, Claude Code received the project's context in 4 of 4 runs and saved in 4 of 4, while its stop hook never fired at all in that mode. Thirteen of the fourteen harness rows still read "not measured", and the product says so rather than implying reach.

There is a dedicated file in this brain covering how it is structured, what belongs in it, how it is set up and what it measurably does.

Since version 4.3.0 the rail place is **Projects** (it was Context, the Project context screen): a project is a notebook your agents share — they read it when they start, and write in it when they stop. Each project has one line of state and three tabs (since version 4.13.0): **Handoffs** (what needs you, the latest handoff the last agent harness left as a card, who can continue on this computer, and a timeline of every save in which each dot opens that save; the latest handoff of each harness on each computer is kept in full, an older save keeps only its headline), **Agent harnesses** (a grid of each agent harness on each computer; the Claude app is one row, its Code tab) and **What they read** (a picture to scale of what every agent harness reads at the start — the guide, brief, latest handoff, recent saves and the foundations — then the rows Brief, Foundations and Your brain and Team's brain; the reading budget caps only the documents set to Always read); Pro is a second layout of the same data and never hides a warning, a cost or a task. **Fix in Setup** connects a harness. The **Agent harnesses** tab (its connection steps, since version 3.77.0) checks, for one project on one computer, whether each agent harness can reach it — its MCP entry, the two skills, the instructions in `CLAUDE.md` or `AGENTS.md`, a committed `.curator-project`, and a newer handoff waiting from another computer — and offers a fix for each problem. The check never writes to your repository; the app writes to a tool only when you press its **Connect** button (**Connect Codex**, for example) in Setup's Connect your AI agent section, or on a project's Agent harnesses tab, and then only that tool's `my-curator` MCP entry and skills, after a preview and with a copy of the original kept.

**Since version 3.67.0 each project also has a reading budget, named in tokens and drawn as a context-window meter since version 3.70.0** — the governing rule, in the maintainer's own words, is "the right context, not all of it." At the start of a session an agent is meant to get its foundations, the last state and the brief; everything else is on demand. Until you set a budget, nothing changes: every session still gets up to 120 KB of document text, as before. Choose one of seven presets — Index only (0), Lean (32 KB, ≈8.2k tokens), Standard (64 KB, ≈16.4k, recommended), Deep (128 KB, ≈32.8k), Large (256 KB, ≈65.5k), Extra large (512 KB, ≈131k) or Max (800 KB, ≈205k) — since version 3.76.0 the picker quotes each in the same bytes ÷ 4 figure the meter draws — and the project becomes *planned*: only documents marked **Always read** arrive with their text at the start; everything else is listed by name and opened **When needed**, or, marked **Hidden**, kept off the list entirely. Since version 4.13.0 the What they read tab's picture draws your whole context window to scale (the Window, the Reading budget and your agent harness's share are set behind **Change window or budget…**), your harness's share (what your agent harness loads for itself; shown in Pro) hatched at the left as an estimate you enter yourself, and The Curator's own share broken into layers — never added together, so the two kinds of figure (measured versus estimated) are never confused. A bootstrap too large for one MCP reply now arrives in pages, so a large budget is never silently spilled into a file the agent never opens. A free, no-key helper — **Fit them to the budget** (it was "Suggest a reading plan" until version 4.13.0) — proposes a start state for every document from your brief and each document's size and role, as a preview. Nothing changes until you apply it.

## How do I connect my agents, and what is Setup?

**Setup** is the one panel that shows what is set up for your agents and brains, headed "Setup · N left" (what Setup can still fix on this computer). It opens by itself once, on a new install, and never blocks the app; the rail's **Setup** entry reopens it from any page. Its **Connect your AI agent** section connects an agent harness from one card: what changes, one **Connect** button (a kept copy of each file, Undo for 30 days), or **Let my agent do it** (one prompt your agent runs as `my-curator setup`); it never installs hooks or commits. What a harness needs, per computer and per project: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#5b-connect-an-agent-harness-what-it-needs-and-what-you-do

Since version 4.18.0, for one person: **Orchestrate this project** (in Setup) lets one agent, the orchestrator, plan the work as **Tasks** in the project's Spec; every other agent builds its own tasks, reports their state when it saves (In progress, In review, Blocked), and checks in after each finished step. Home's **Who is working where** and the project's **Tasks** tab show who is doing what; a blocked task shows as Needs you at once. The optional **fast lane** (turned on once per computer, in Setup's Add this computer) brings handoffs and Tasks to your other computer in about 2 minutes, beside Backup. **Remove from this computer** is Connect in reverse, with a preview and Undo for 30 days. A harness that has never saved a project is "Not on this project" there and raises no notices. Team projects (several people) are planned for 4.19.0. Orchestration: https://github.com/talirezun/the-curator/blob/main/docs/user-guide.md#13f-orchestrate-a-project-several-agents-one-plan

## Do my agents actually save, and how would I know?

Nothing forces an agent to save. The discipline is carried by a skill, an agent instructions section in the project's `CLAUDE.md` or `AGENTS.md` (Setup writes it, or you paste it yourself), and — where a harness has a usable lifecycle hook — a hook The Curator can install for you. All three are advisory: a session that ends without saving leaves the previous handoff in place, which is stale rather than damaged.

So the app measures it instead of promising it. Since version 4.13.0 a project's **Handoffs** tab shows every save as a dot on a timeline, and Home says which agent harness is open, in use or used when. Until 4.13.0, in Pro, a project's History drawer (Pro's History tab before 6.1, Now's Record band until round 3) showed an **Agent connections** row (the Memory step's first row before 4.3.0; called *Agent sessions* through version 3.73.x and *Capture* through version 3.69.0; the on-disk name is unchanged), one line computed from a local, content-free log of which tools were called: how many connections in the last 30 days, how many started with the project's context, how many saved before stopping, and how many read and did not save. A connection is one MCP server process, not a conversation — Claude Desktop can hold many conversations in one. It counts only connections that reached the project through the MCP server — a session started only by a lifecycle hook or `my-curator context` at the command line is not counted. When there is nothing to report, the row says why rather than reading "0 connections": "no usage log" if this computer has no MCP usage log at all, "not logged" if saves exist but none was recorded through the MCP server; the "last 30 days" figure appears only once a count was actually taken. It is stated in words, never as a percentage, and it reports rather than blocks.

As of 20 September 2026 exactly one harness has been measured against the protocol — Claude Code, four runs per arm. With the hook installed, the context reached the agent in 4 of 4 sessions and 4 of 4 saved before stopping; in that same headless mode the stop hook never fired at all. Every other harness reads "not measured", in the product and in the documentation.

## What licence is it under, and can I use it at work?

The Curator is open source under the **MIT License** — the app, the interface, the adding and Ask pipeline, Health, Backup, the My Curator MCP server, every test suite, and all documentation.

**Ten files are not.** The Shared Brain backend modules, listed by exact path in `LICENSES/ENTERPRISE-FILES.txt`, are source-available under the **Curator Enterprise License**. They stay fully readable, forkable, auditable and free for personal use; what the license reserves is paid organizational production use with storage backends other than the free GitHub one.

| What | Terms |
|---|---|
| The whole app, minus those 10 files | MIT, unchanged |
| Personal, educational, academic, evaluation, development, testing and research use | Free, always |
| The GitHub-backed Shared Brain — the one that exists today | Free for everyone, forever, organizations included. Written into the license at section 3.1, not merely promised |
| All other organizational production use | Free for this release, permanently. Curator Enterprise license keys do not exist and cannot be purchased, so the license grants organizational production use of this release at no charge, and that grant does not lapse when keys appear. Later releases may drop the clause — section 3.3, the grace clause |
| Two years after any release | That release's enterprise-licensed files convert to the MIT License automatically, section 5 |
| Anything you already have | Keeps the terms it shipped under, permanently, section 6 |

"GitHub-backed" means ordinary github.com. The shipped app has `api.github.com` written into it with no configurable endpoint, so as distributed it cannot reach GitHub Enterprise Server or EU-residency Enterprise Cloud — those sit outside the forever-free grant, though they are still free on this release like everything else.

The license text has not been reviewed by a lawyer, and says so at the top.

## Can I use the name and the logo?

No — neither licence grants rights in them. The Curator name and the Curator logo are trademarks of Tali Rezun. The licences grant rights in the code only.

You may fork the project freely. If you distribute or host a fork, the policy asks you to give it a different name and a different logo, so nobody is left unable to tell whether they are running The Curator or something else. A private fork you run for yourself is unaffected.

Accurate references need no permission at all: "based on The Curator", "compatible with The Curator", "a fork of The Curator", "works with The Curator's Shared Brain". What is not permitted is presenting your product as The Curator, or using the logo in a way that implies endorsement.

## Is it secure, and where does my data go?

The app runs entirely on your local computer. The only outbound calls are to the AI provider you configured — Gemini, Anthropic or OpenRouter — and to GitHub, when you back up to your own private repository or when the app checks for updates.

The server binds to `127.0.0.1`, the loopback address, only. It is therefore not reachable from your local network, and a cross-origin guard rejects state-changing requests from other web origins, which defends against CSRF and DNS rebinding. It still has **no per-request authentication**: it is a single-user local app and should not be reverse-proxied onto a public network.

Credential files — `.curator-config.json`, `.sync-config.json`, `.sharedbrain-config.json`, `.env`, and the `.knowledge-git/config` that holds your back up token — are gitignored, never committed, and written with `0600` owner-only permissions.

One thing "local" does **not** mean: it is not private from your AI provider. What you add, what you ask in Ask, and the wiki pages selected to answer a question are all sent to whichever provider you configured, on that provider's own terms. Choosing the provider is how you choose those terms.

## What can The Curator not do?

This list is deliberate. Every item is a limit, a refusal or a known gap the project states rather than hides.

- **It is not a hosted service.** No account with the project, no server of the project's, no cloud backup you did not set up yourself, no web-accessible version of your wiki and no support tier.
- **It does not read everything you point at it.** Three file types only — PDF, Markdown and plain text. No OCR, so a scanned or image-only PDF is refused. No web fetching: a source recorded as a URL is stored as text and never retrieved. There is a per-source input cap of 80,000 characters, so a very long document is truncated with a visible warning rather than silently half-read. There is no screen in the app listing the files you have already added.
- **Its undo is narrow.** Health changes (merges, link repairs) can be undone from Health › Recent changes for 30 days, on the computer that made them, and only while none of the pages has changed since. Add and compile have no undo; a deleted domain goes to the trash. Beyond that the recovery route is git, through Backup.
- **It does not back up by itself.** No timer, no background push, no background pull. Every back up is a click. Automatic back up was researched and deliberately not built.
- **It is not multi-user and it is not a server.** Shared Brain is not real-time collaboration: it is push, administrator-run combine, and pull.
- **It does not force your agent to save.** Saving is advisory. Since version 3.63.0 there are hooks, where a harness has one that can carry the ask, but a hook may only ask, inject context or record — it never writes the handoff, because a fabricated one is worse than a missing one. A session that ends without saving leaves the previous state — stale, never corrupted. That is the fail-safe direction and the reason no enforcement was added, but it means the memory layer is inert until the continuity discipline is installed in whatever agent you use.
- **The app cannot write your handoffs.** They have exactly one writer, an agent, by design. The app reads them. The brief is the exception and always was the human's.
- **The app can edit a curator-owned foundation, but not a copied one.** A repository-owned document is a byte copy: the app can only refresh it, never edit it, and points you at the checkout instead. A curator-owned one can be created, edited, removed and mirrored-in from a file on your computer, in the app itself, or written by an agent on your instruction. Nothing selects what belongs in a project's foundations automatically, and nothing summarises a foundation on the way in or out.
- **A browser-only assistant cannot use the MCP server.** The bridge is a local child process, so the client has to be able to start a local program. That is a limit of the transport, not a choice about vendors.
- **Two agent harnesses on one computer will overwrite each other** in a shared work-stream. Give each one its own scope.
- **A handoff does not bind the next session.** It reliably tells the next session what it does not know; measurably, it does not stop a model deciding it knows better.
- **Ask is single-domain and bounded.** It talks to one domain at a time, never reads your other conversations, sends only the recent part of the current thread, and loads a bounded slice of the wiki per question (since version 4.14.0 a planning step picks the pages, and a 3D **Map** beside Ask shows which pages an answer read). It cannot add a file you drop into it. Since version 3.64.0 it can also read one pinned project's context beside the wiki, within a separate budget — but only read it: Ask never writes to a project.
- **A conversation inside a read-only Shared Brain is not saved.** You can ask a read-only copy questions, but the thread lives only in memory while the app is running, and the answer says so.
- **Free is not unlimited.** The free provider tier is rate-limited — enough to try the product, not enough to work in it all day.
- **Cross-domain wikilinks are not supported.** Domains are siloed on disk; cross-domain reasoning happens at read time.
- **Two Ask modes are designed and not built.** The Ask ships Discover, which asks, and Compile, which writes; Dictate and Curate exist as designs only.
- **Some things have shipped without a human ever looking at them.** Several recent surfaces, including parts of the desktop shell, were verified by executing their logic in tests rather than by being rendered and photographed, and the changelog says so per release. Tested and seen working end to end are different claims here.
- **Thirteen of the fourteen per-harness hook rows are unmeasured.** Version 3.63.0 shipped the hooks and the measuring instrument; version 3.64.0 ran the protocol once, against Claude Code. Every other row says "not measured" rather than implying that it works. Even the measured row is partial: the session-start hook fired in 4 of 4 runs, and the stop hook never fired at all in headless mode.
- **Small measurements are reported as shapes, not rates.** Where the project quotes a result at four runs per arm, that is the measurement it has, and it says so.

## What version is it, and is the project active?

Version **3.98.0**, as of 14 November 2026. The project is open source, active, and developed in the open at https://github.com/talirezun/the-curator, with releases published on GitHub. It had 95 stars and 15 forks on 23 September 2026; the live count is on the repository page.

Most of the recent work comes from the maintainer using the product for real and reporting what broke. The project keeps a long, unedited changelog as its memory, and treats a false claim in a document as a first-class defect, because several of its documents are read by AI models and a wrong sentence changes what an agent tells a user.

Release notes and every downloadable file: https://github.com/talirezun/the-curator/releases — the official website, with a one-page overview and this assistant, is https://mycurator.xyz
