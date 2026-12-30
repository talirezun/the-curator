# The Curator: what it is, what it costs, and what it does not do

## What is The Curator?

**Your brain → your team's brain → your agents' brain.** The Curator is a free, open-source app on your own computer that builds and keeps the context your work runs on, as plain markdown files you own:

| Brain | For | What it does |
|---|---|---|
| **Your brain** | Knowledge workers, writers, researchers, anyone who reads a lot | You drop in sources (PDF, Markdown, text, CSV) and an AI compiles them into an interlinked wiki per subject (a **domain**): a summary per source plus pages for the people, tools and ideas in it, all linked. Every new source deepens the pages that exist instead of adding copies. You **Ask** it questions and get answers that cite the pages; the **Map** beside Ask (the v4.14.0 Constellation release) shows those pages in 3D; **Health** keeps it clean; Obsidian reads it as a graph. Figures, prices and specs are kept exactly, with their period, so a brain holds how a company or product evolved over years |
| **Your team's brain** (optional) | A cohort, a research group, a company | A **Shared Brain**: one wiki built together on a GitHub repository the group owns. Each member keeps a private brain and sends only the domains they opt in |
| **Your agents' brain** (the newest) | Anyone who builds with AI agents | The context engine for several agent harnesses (Claude Code, the Claude app, Codex, Antigravity, OpenCode, Cursor…) and several computers on one project: every agent reads the same brief, foundations and newest handoff when a session starts and saves where the work stands when it stops. You can start a new project by talking to an agent (**Just talk**, nothing made until you press **Yes, start** in The Curator), and one agent can plan the work as **Tasks** for the others. The fast lane keeps your computers in step |

Use any of them on its own. Everything lives in one knowledge folder on your computer and, if you choose, in your own private GitHub repository: no account, no database, no service of the project's in between. The software is free; the only cost is an API key with an AI provider you choose, and only when the app itself calls a model.

## Why does The Curator exist?

Claude Projects, ChatGPT Projects and Cursor rules each keep your context inside one vendor's product, and you leave it behind the day you switch tool, model or computer. The Curator's answer is structural: there is no proprietary store to leave behind. Knowledge is markdown in a folder you chose, backup is your own GitHub repository, and the bridge to AI agents is MCP, a protocol any local MCP client speaks. It is built on Andrej Karpathy's llm-wiki idea: dedicated, compounding wikis per subject instead of one notebook where everything gets lost.

## How is this different from RAG or a search over my documents?

Retrieval (RAG) pulls chunks from raw files at question time, answers and forgets; nothing compounds. The Curator compiles: a model reads a source once and writes persistent pages, and every later source updates those pages and links them both ways. No vector database, no embeddings: the `[[wikilink]]` graph is the structure, and you can open and edit every page.

The trade-off: the writing pass costs money and time up front (adding sources is nearly all of the bill), and a wrong page persists until corrected, which is why Health exists and every summary links to its original source. A typical source becomes about 18 to 20 linked pages, depending on the model (measured between 5 and 27).

## What are the three kinds of context, and the one rule?

| Kind | What it holds | How it changes |
|---|---|---|
| Knowledge (the wiki) | Entities, concepts and summaries, cross-linked | Accumulates: a new source updates existing pages |
| Working state (the brief, the handoff, the save history) | Where a piece of work stands, per project | Supersedes: each save replaces the last, so a resolved blocker cannot come back |
| Foundations | A project's architecture, decisions, conventions, held verbatim | Replaced whole: never merged or summarised. One project can mix documents written here, copied in, and copied from up to 8 folders or repositories |

**Knowledge accumulates, state supersedes, a foundation is replaced whole.** Put something durable into working state and the next save removes it. An architecture document can go either way: into a domain it becomes wiki pages; into a project's Foundations it is kept verbatim for agents.

## Who is it for?

| Profile | What they use it for |
|---|---|
| Writers, podcasters, content creators | Turning years of reading into a cited script or outline |
| Researchers and academics | Batch-loading 20 or more PDFs, finding the gaps between methods, keeping the actual measurements; seeing an answer's sources on the Map |
| Executives, strategists, founders | Synthesising reports, interviews and market research past their own recency bias |
| Companies and teams | A company or product brain tracking plans, budgets, prices and decisions year to year, exactly as written; one shared wiki through Shared Brain |
| Consultants, educators, experts | Keeping proposals and agreed terms; selling recurring access to a curated brain |
| Software architects and builders | Asking why a decision was made years ago; carrying where the work stands across sessions, agent harnesses, models and computers; orchestrating several agents on one project |
| Personal growth | Connecting journal entries and book highlights to see recurring patterns |

## What platforms does it run on?

| Platform | How you install it |
|---|---|
| Mac | The Mac app: Apple chip https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-AppleSilicon.dmg or Intel chip https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Mac-Intel.dmg (about 140 MB; it carries its own runtime). Or a one-command shell installer |
| Windows 10 or 11 (64-bit) | The Windows app, recommended: https://github.com/talirezun/the-curator/releases/latest/download/TheCurator-Windows-Setup.exe, per user, no administrator rights, its own runtime and git, an optional tray icon. Or a one-line PowerShell installer that runs it in a browser tab |
| Linux (and Mac) | Manual setup: git, Node.js (current LTS, 18 minimum), `npm install`, run the local server, open `http://localhost:3333`. A first-class path |

The apps update themselves (each download is checked against the size and sha256 GitHub publishes). Features are the same everywhere. Neither app is signed with a paid certificate yet, so the browser and the system ask before the first install; the screens, one by one, are in the user guide file.

## Which AI providers does it work with?

Any one of three (a key is needed only for adding sources and Ask in the app, not for agents): **Google Gemini** (a rate-limited free tier: enough to try, not to work all day), **Anthropic** (paid only) and **OpenRouter** (one key onto many vendors, with free routes for Ask). Local models (Ollama, LM Studio, llama.cpp) are not available yet.

## How much does it cost to run?

The app is free. You pay the provider only for features that call a model: **adding sources is nearly all of it**; Ask and AI-assisted Health are cents.

| Model | Provider | Price per 1,000,000 tokens | Note |
|---|---|---|---|
| Gemini 3.5 Flash Lite | Google | $0.30 in, $2.50 out | The Gemini default; free tier available |
| Claude Haiku 4.5 | Anthropic | $1.00 in, $5.00 out | The Anthropic default |
| Claude Haiku 5.5 | Anthropic | $0.10 in, $0.50 out up to a 100,000-token prompt; $0.50 / $2.50 above | The cheapest Anthropic model; each call is charged at its own rate. Measured best at keeping facts (88% at $0.020 a source, against 39% for Gemini 3.5 Flash Lite) |
| Solar Pro 4 | OpenRouter | $0.15 in, $0.60 out | The OpenRouter default |

One model runs every AI job (add, compile, Health, Shared Brain, reading plans), and every button that spends money says first what it will cost and afterwards what it did cost. Ask keeps its own model picker. Settings shows one price for an article and one for an answer, and a price above the one you agreed to waits for your press. Across the measured models prices span about 50 times on input. An admin running a large group's Shared Brain combine weekly is more like 10 to 20 euros a month.

## What costs nothing?

Reading pages, managing domains, Backup and the fast lane, Health's structural check, and every agent working through the MCP server. None of those call a model. Claude & ChatGPT runs on Cloudflare's free plan, on your own account.

## What is Shared Brain?

The team's brain: a group building one wiki together without merging private notes, one opted-in domain at a time. Members send AI-written summaries of the domains they opt in to the group's private GitHub repository; the admin combines them; the combined wiki comes back to every member as a **read-only copy**. Two codes: an invite code (metadata only, safe to share) and each member's own GitHub token. GDPR Article 17 erasure is built in, with two intellectual-property modes (groups, enterprises). Access can be sold today with no-code payment tools. It is an **opt-in beta**: data sits in the United States (one API host), and deleting a page in your own domain does not remove it from the shared wiki; that is what erasure is for.

## Can it remember what my AI agent was working on?

Yes, that is the agents' brain. An agent saves where the work stands over the local MCP server and the next session reads it back, together with the brief and the project's foundations, in one call, so work survives a change of session, agent harness, model or computer. A `my-curator` command reads and writes the same files from a shell. **Orchestrate this project** lets one agent plan the work as Tasks for the others, the optional **fast lane** brings handoffs and Tasks to your other computer in about 2 minutes, and a **Team project** (new in 4.19.0) shares one list of tasks with people you trust.

## Do my agents actually save?

Nothing forces an agent to save. A skill, a short section in the project's `CLAUDE.md` or `AGENTS.md` (Setup writes it) and, where a harness has one, a hook all ask it to; a missed save leaves the previous handoff, stale but never damaged. Measured on Claude Code, four runs per arm: the skill alone saved 0 of 4 headless runs, the instruction-file section 3 of 4, the hooks 4 of 4. Other harnesses are not measured, and the product says so. A project's Handoffs tab shows every save on a timeline, and Home shows which agent harness is working where.

## What licence is it under, and can I use it at work?

**MIT** for the app, the MCP server, every test suite and all documentation. **Thirteen Shared Brain backend files** (listed in `LICENSES/ENTERPRISE-FILES.txt`) are source-available under the **Curator Enterprise License**: readable, forkable and free for personal use.

| What | Terms |
|---|---|
| Personal, educational, academic, evaluation, development and research use | Free, always |
| The GitHub-backed Shared Brain (ordinary github.com) | Free for everyone, forever, organizations included (section 3.1) |
| Other organizational production use | Free for this release, permanently (section 3.3) |
| Two years after any release | That release's enterprise files become MIT (section 5) |
| Anything you already have | Keeps the terms it shipped under (section 6) |

The shipped app reaches only `api.github.com`, so GitHub Enterprise Server and EU-residency Enterprise Cloud sit outside the forever-free grant (still free on this release). The licence text has not been reviewed by a lawyer.

## Can I use the name and the logo?

No licence grants them; they are trademarks of Tali Rezun. Fork freely, but a distributed or hosted fork needs a different name and logo. "Based on The Curator", "compatible with The Curator" and "a fork of The Curator" need no permission.

## Is my data private, and where does it go?

Your pages, keys and settings are files on your own computer. The Curator has no account, no server of its own and no advertising or tracking.

| Who gets something | What | When |
|---|---|---|
| The AI provider whose key you added | The source you add, your question and the pages chosen to answer it | Only when you press a button that uses AI |
| GitHub, your own private repository | Your wiki, conversations, the full text of your sources, briefs, handoffs, foundations; never keys, never original source files | Only if you connect Backup |
| A group's repository | Shared Brain: AI-written summaries of the domain you opted in. Team project: tasks, a short handoff per task, your name, agents and computer names | Only if you join one |
| Your agent harness and its AI company | What your agent reads from The Curator | Only if you connect one |
| Your own Cloudflare account, and Anthropic or OpenAI | Claude & ChatGPT: your server there reads the domains you ticked from your Backup repository and answers Claude or ChatGPT; if you switch **May save** on, saves wait on your server until **Back up now** brings them home; no log of questions | Only if you set up Claude & ChatGPT |
| GitHub's public releases | A question for the newest version | When it checks for updates |

Do not add what your provider may not see. The server listens on `127.0.0.1` only, with a cross-origin guard on every change; it has no per-request authentication, so never put it on a public network. Keys and tokens live in owner-only (`0600`) files that are never committed.

## What can The Curator not do?

- **It is not a hosted service**: no account, no cloud copy you did not set up, no web version of your brain run by the project, no support tier. (Claude & ChatGPT is a server you run on your own free Cloudflare account; it reads by default, and from 4.25.0 both can also save once you switch saving on.)
- **Four file types only**: PDF, Markdown, text, CSV. No OCR (scanned pages are not read), no web fetching, and a source over 80,000 characters is cut with a visible warning.
- **Undo is narrow**: Health and Setup changes, and the newest page save from Claude & ChatGPT into a brain, can be undone for 30 days on the computer that made them; adding a source cannot; a deleted domain, project, handoff, idea from your phone or conversation goes to the Trash (one delete card, nothing typed, **Undo** right after or **Settings → Trash → Restore**). Beyond that, git history through Backup.
- **Backup does not pull by itself.** **Back up now** runs both ways and brings home any saves waiting on your Claude & ChatGPT server; automatic backup (opt-in, every 15 minutes) only sends and does not fetch saves. The fast lane carries only handoffs and Tasks.
- **It is not real-time collaboration**: Shared Brain is send, admin combine, get updates.
- **It cannot make an agent save**, and the app never writes a handoff: an agent does. A handoff informs the next session; it does not bind it.
- **A browser-only assistant cannot use the full MCP server** (ChatGPT or Claude on a website or a phone): that server must start as a program on your computer. Since 4.21.0 those can read your brain and projects through your own server (Setup › Claude & ChatGPT), as of your last backup. From 4.25.0, once you switch **May save** on for Claude, ChatGPT or both, they can also save notes, plans, pages and new brains on your server, and **Back up now** on your computer brings them home; brains made on your computer stay read-only (a note left in a project you already have at home lands as **An idea from your phone**, separate from handoffs and never given to agents unless you choose to).
- **Ask reads one domain at a time** (plus one pinned project's context, read-only), a bounded set of pages per question; cross-domain wikilinks are not supported.
- **Orchestration alone is for one person**; a Team project (4.19.0) lets several people who trust each other share one list of tasks. It has been tested against GitHub with two accounts, in an organization and in a personal account; what is not tested yet is listed in the user guide file. The fast lane has been run between two Macs, not on Windows or Linux.
- **Small measurements are shapes, not rates**: where a result is quoted at four runs per arm, that is all it is.

## What version is it, and is the project active?

Active and developed in the open at https://github.com/talirezun/the-curator, with releases at https://github.com/talirezun/the-curator/releases . These files describe version 4.26.0; the newest one is shown there. The official website, with this assistant, is https://mycurator.xyz.
