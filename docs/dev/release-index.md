# Release index — one line per archived release

> The one-line index of every release whose full row lives in [CHANGELOG-ARCHIVE.md](../../CHANGELOG-ARCHIVE.md). Moved out of the auto-loaded `CLAUDE.md` on 2026-09-23 verbatim; `scripts/test-changelog-completeness.js` reads THIS table and proves it equals the archive's rows as a set. When a release archives a row out of `CLAUDE.md`, it adds that row's index line at the TOP of the table below, in the same change.

### Archived releases — one line each

Full rows: **[CHANGELOG-ARCHIVE.md](../../CHANGELOG-ARCHIVE.md)** (`grep` it for the
version string; each row is one long line, so `grep` returns the whole entry).
**This order is the archive's order, and it is not strictly chronological** — it
continues newest-first to `v3.0.7`, then an *ascending* block of early commit SHAs
and `v2.1.0`–`v2.4.1`, then a second descending block from `v3.0.6` to `v2.4.2`.

| Release | Headline (one line — the full row is in the archive) |
|---|---|
| `v4.26.2` | The menu bar icon is live (the middle dot 1 to 2 seconds after an agent's call, out 30 seconds after the last one), a press on Your brain's side list is no longer lost (v4.26.1 had announced that repair without carrying it), and corrected sentences about v4.26.1. |
| `v4.26.1` | The menu bar and tray icon shows when an agent on this computer is at work (four states), Setup writes `CLAUDE.md` for Claude, an opened merge message goes quiet until news, **Not now** counts everywhere, both folders of a doubled project are named, a lighter Setup and a live job that can finish. Its row also announces a repair of Your brain's side list that it did not carry: that came with v4.26.2. |
| `v4.26.0` | "Just talk": start a project by saying it and pressing Yes, start, one Home that shows who works where (also in the cloud), a plain "Your backup" card, one delete card with Undo, and warnings you can put away. |
| `v4.25.0` | "The cloud records": Claude and ChatGPT on the phone and the web can save notes, plans, pages and new brains on your own server, and Back up now brings them home. |
| `v4.24.1` | "Every map, every handoff": the Map is one press from every brain, every handoff is kept in full and read day by day, the menu bar dot lights only for what waits for you, and an agent can be marked Not used in this project. |
| `v4.24.0` | "Ready for everybody": Pro has its live pictures back (Home, All projects, three tabs of a project), one short list of models with one price, Continue… hands the words to another agent, the first ten minutes for a new brain, a kept Cloudflare token, and signing prepared but off. |
| `v4.23.0` | "Simple": two levels (Pro off: your knowledge and the next thing to do; Pro on: the work of all agents over time), one version of every other page, a project on one page, Backup on one page, Every save as rows, Update of the phone server waits for Cloudflare, and picks move on from a vanished OpenRouter model. |
| `v4.22.0` | "Exact": PDF tables read cell by cell, the full text of every source kept beside its pages, one exact look-up for Ask, agents and the phone, unwritten pages named with one priced press, Combine without a model (both facts stand), the handoff before this one kept, Setup in six blocks, a backup one can watch, and phone server version 5 (My Curator Cloud MCP). |
| `v4.21.1` | Claude & ChatGPT can be set up from the installed app (the packed app lacked its server), "Not committed yet" opens its own project with a request that touches only The Curator's section, the plan can be read whole, Your brain's door reads "Use your brain in AI apps", and a new computer can start from GitHub. |
| `v4.21.0` | Claude & ChatGPT on the phone and the web through your own read-only Cloudflare server (set-up from an installed app failed until v4.21.1), Setup's flows with one action row, Claude Code in the terminal as its own agent harness, rename and delete repaired, a new Home with one map of where your knowledge moves, the Agent harnesses tab and Settings in one shape, and no false "Another Curator is running" on Windows. |
| `v4.20.0` | Backup never replaces a newer text with an older one (one settle step after every merge, kept copies beside), one Setup page for every GitHub token that tells a read-only token from one that writes, the Tasks page for one to six people, Setup's wide form as a tree, a lighter app, and the owner's findings F31 to F67 on v4.19.0. |
| `v4.19.0` | Team projects for people who trust each other (one branch per person and computer, a task starts only after its person presses Accept), a three-answer widget, a lighter app (no web cache, the resource gate), and the owner's findings F1 to F9 and F11 to F30 of the first real two-computer run. |
| `v4.18.1` | Hotfix: The Curator no longer rewrites the knowledge git index on every Sync status reading (8.6 GB written in 8 hours on the owner's laptop); one copy per real index per process, guarded by the new `test-idle-writes`. |
| `v4.18.0` | Several agent harnesses, one plan, one or several computers: Orchestrate a project (a Spec, an orchestrator and workers, a Tasks tab), Home's "Who is working where" alive, task-based continuity, a fast lane that keeps your computers' handoffs in step beside Backup, Remove from this computer, and the owner's production findings P1-P15 from v4.17.1 answered. |
| `v4.17.1` | The owner's live test of v4.17.0, answered on his real states: Setup reads "Setup · N left" with one next card and two levels; the agent instructions in a project become a short, stable section (full text from `get_project_context`, one-press migration, the person's own words kept); Connect writes Codex, OpenCode and Antigravity itself and says Connected only when the harness sees it; the app never overloads the computer; an entry gone for 3 days without a call is "lost its connection"; one Wide panel toggle. |
| `v4.17.0` | Pages show, Setup does: every place that sets something up for agents opens ONE per-computer Setup panel (sections by need, item drill-ins, the door); skills judged by known versions (an earlier release's skills are "Update available · still works"); Settings keeps preferences only (four tabs); release gates press every button on simulated computers and check their counts agree. |
| `v4.16.2` | Two tabs of Agents' brain no longer die on a computer where a project is idle ('Folder not set', 'waiting'), a stray status word degrades instead of killing a tab (`safeKind`, strict in tests), and Setup's "Set the folder…" opens the folder picker. |
| `v4.16.1` | Setup's Agents' brain section reports on the project you are looking at, the project-folder row follows the in-use rule and says what the folder is for, the Setup ring is still, and the red "did not survive the save" banner appears only for a real loss. |
| `v4.16.0` | Setup: one right-side panel that says what is ready and connects any agent harness with one press on every OS (one installer, three doors); a redesigned rail with Setup always one press away; agent instructions in the glossary's words and safe for Antigravity. |
| `v4.15.0` | The word pass: one name per thing across the app, the server and MCP sentences, both skills, the README, every doc and llm-docs, from the owner-approved glossary, with a new public docs/glossary.md; the Handoffs timeline names a Claude Code save "Claude Code". |
| `v4.14.2` | Home and the sidebar agree on what needs you: a folder need only for a project in use on this computer, folder needs grouped into one row, one count everywhere, a save named by the harness that wrote it. |
| `v4.14.1` | Agents' brain finished after the v4.14.0 audit: Rename works again, `seen` holds only delivered documents, Home's needs no longer wait for a visit, "In use now" per project, New project and Set the folder as drawers. |
| `v4.14.0` | The Map release: a 3D map of the brain beside Ask with answer focus, Select and ask, layers and a light map; Ask plans which pages to read, then reads them; "latest" and "in month" questions select by publication date. |
| `v4.13.0` | Who is working, handoffs, and what they read: Home says who is working where (in use now, open now, used), optional needs can wait (Not now, this computer only), an opt-in automatic backup every 15 min that sends only and pauses instead of answering, Agents' brain's Handoffs tab, What they read rebuilt into drawers with one Add a document door, and Back up now and automatic backup refuse to send an unfinished git state or conflict marks. |
| `v4.12.1` | Quick truths after v4.12.0: one backup count everywhere (a grey rail count while changes wait, ◆ only for a need), one computer for one disk (no more "MacBook Pro · 2"), every computer named in Projects, a "Picks it up" row that presses, and Pro's steps table without per-computer or prose cells. |
| `v4.12.0` | Computers get a name and are shown once; "in use" decides what needs you (one count); Home says who is working where; Next session splits Recent from Past sessions; Backup is rebuilt as "Backup and your computers" with the originals told honestly, and a previewed, undoable fix for garbled file names. |
| `v4.11.2` | Audit and polish after v4.11.1: the connect doors never say Ready for an entry that cannot work, a newer "Token rejected" is never hidden by an older "Token works" (which now means read AND send), drawer footers sit at the bottom, the paid button's price is readable, upload file names stay UTF-8, and the Claude app's 17-digit token no longer blocks Install for me. |
| `v4.11.1` | Polish after v4.11.0: one connect drawer for both doors, the Claude app and Claude Code told apart, one stepper system with a neutral waiting mark, Team's brain's words and first-send pages, "Back up now", a Health ring centre that fits, and a long Shared Brain name that stays inside its node. |
| `v4.11.0` | Phase 6 redesign, round 3: Projects rebuilt so a newcomer can use it (Next session · Agent harnesses · What they read), the agent harness setup simplified, and the three brains joined — Home, Your brain, Team's brain, Agents' brain on one rail, with Sync shown as Backup and Chat as Ask. |
| `v4.10.1` | An instruction block with your own additions reads "current, with your edits" instead of "older", and the block names the domain when the project's name is in more than one domain. |
| `v4.10.0` | Phase 6 begins: kit v2 (the three brains, five states, one button system, icons, seven visual components, five page bands, the right-side drawer, the page-language contract) and Projects rebuilt as Your agents' brain — the relay of saves, who resumes from it, the honest readiness grid, one needs-you band, tabs Now · Agent harnesses · Starting kit. |
| `v4.9.1` | Chat › Save to wiki shows its progress and no longer blinks; Domain › Add's ingest report lines up with the drop field. |
| `v4.9.0` | Agents setup on Projects: every agent needs three things and one save from this computer — the Agents tab opens on the project's instructions card (Copy the instructions · Show the files), then one checklist card per agent (Connected · Knows how to use The Curator · Knows this project · Has saved from this computer, the proof), each line with where it lives, a plain reason and one action; Pro's "Per harness" view is retired for All computers / This Mac; a fix appears once. |
| `v4.8.0` | Sync rebuilt on the shared kit: one object page with no sidebar — one sentence says where the backup is, when it last ran and how many changes wait in each direction; Simple is Back up now, an Up row, a Down row and the Shared Brain row; Pro adds the figures, Push only and Pull only, changes by domain and the list of files — and "Another install already syncs this folder" is no longer a dead end. |
| `v4.7.0` | The Domain page's Shared Brain tab rebuilt on the shared kit: one status sentence, one row per task (What leaves this computer · Send your contributions · Get the group's updates · Skipped pages · Access token · Leave…), a "Next steps" checklist for a new brain, a typical price RANGE for Send and synthesis, Join and Start from the domain itself, and an admin who can run synthesis and invite someone with Pro off. |
| `v4.6.0` | Settings rebuilt on the shared kit: one page with five tabs — General · AI model & keys · Knowledge folder · Agents · Trash — one status sentence, no sidebar, Simple and Pro per tab; "MCP bridge" is Agents, Spending limits move under AI model & keys, the GitHub read token stays in Simple, and every door lands on the row it means; plus two owner fixes on Projects (the note's facts in one card; every agent row that needs you says why). |
| `v4.5.1` | Moving between places is smooth: the rail answers in the press's frame, the old page fades out while the new one fades in (never through blank), and each place shows what it last knew while it checks for news; plus two urgent Shared Brain wizard fixes — clicking outside it never closes it and only Discard discards, and the "Your token" step shows both token cases. |
| `v4.5.0` | Chat rebuilt on the shared kit: ask your pages a question; every answer shows the pages it cites and what it cost — Simple is the text, the domain, Send and one quiet line with a typical price RANGE; Pro adds the instruments, including a "What was read for this answer" table; Compile to Wiki is now Save to wiki. |
| `v4.4.0` | The Domain page rebuilt on the shared kit: one object page with tabs — Add · Pages · Health in Simple (Projects and Shared Brain when the domain has one), all six with Pro on, Files included — one status sentence instead of five numbered sections, and a read-only Files tab. |
| `v4.3.0` | Simple and Pro, rebuilt: one shared kit of seven UI parts with one figure formatter, and the Context page rebuilt as Projects — a notebook your agents share, with Now · Agents · Starting kit in Simple and History · Budget · Computers in Pro, and one Connect an agent flow. |
| `v4.2.2` | A failed update check that a retry fixed now says "try again" instead of "not in the expected form", and the check no longer cuts off a slow download of GitHub's release list. |
| `v4.2.1` | Sync asks before it would delete a lot: the GitHub backup can no longer be silently emptied, and a pull no longer silently deletes pages on this computer. |
| `v4.2.0` | Pro mode, and a Context page a person can follow: one free app-wide Pro switch that only reveals, a simple Session start and a harness-centred Setup step by default, the word "agent harness" everywhere, and a visible hover and pointer on every control. |
| `v4.1.2` | A safety-fix release for the setup flows: changing the knowledge folder can no longer delete your domains from GitHub, Sync's git never goes through a shell, a damaged settings file is never overwritten, a Shared Brain Pull never deletes your own pages, and Check entry runs only this app's own node. |
| `v4.1.1` | Test-only: the live ingest suite reports a high broken-link rate as inconclusive model variance instead of failing, so a model's noisy run no longer turns the README's Tests badge red. |
| `v4.1.0` | On Windows the tray widget looks and works like the Mac one: a left-click opens a popover with the Mac widget's rows, captions, dots, bars and activity strip, a right-click the plain Windows menu; stable-name download links for every installer. |
| `v4.0.1` | The Windows tray icon shows the Mac widget's real state (an empty ring, a dot only while an agent has just saved), and a left-click opens the widget's menu instead of the app window. |
| `v4.0.0` | The Curator for Windows: a normal Windows app. Download one installer, Next, Finish, and it opens in its own window, with its own git for Sync, a tray icon, one-click Claude Desktop, and updates it installs itself; your notes live outside the program folder and survive every update and uninstall. |
| `v3.99.3` | "Install update" no longer offers the version you already have, forever, on browser installs. |
| `v3.99.2` | Every error is plain words: what happened, whether anything was lost or charged, and the one next step, with the technical text underneath for support; Sync and Shared Brain get Replace token; every message is in a published catalogue. |
| `v3.99.1` | Chat no longer lets one oversized page crowd out the small pages that hold the answer: a long page can be read in part to make room for a page at least as relevant. |
| `v3.99.0` | Six fixes for wikis people rely on: Sync keeps both computers' records, ingest never charges for a run that cannot finish, non-UTF-8 files are named, follow-up documents update existing pages, Health merges repoint every link form, large wikis no longer freeze. |
| `v3.98.3` | MCP agents keep hard data like ingest: compile_to_wiki and the my-curator skill put figures and technical specifics in a Key Facts section, and read it first for an exact figure. |
| `v3.98.2` | MCP search finds the right page far more often: search_wiki and search_cross_domain rank by relevance instead of page size; chat unchanged. |
| `v3.98.1` | Chat citations render as numbered sources when a model lists several in one bracket; docs and llm-docs describe brains that hold numbers and technical documentation. |
| `v3.98.0` | Ingest keeps a source's hard data: a Key Facts section with exact figures, technical identifiers and their period, and chat finds it. |
| `v3.97.1` | A follow-up ingest no longer silently skips updating existing pages: one retry, then Gemini 3.1 Flash Lite for that step, with a notice. |
| `v3.97.0` | Health changes can be undone: every page a Health action changes is copied first, and Wiki health › Recent changes has Undo. |
| `v3.96.2` | Safety release: Health can no longer delete an unrelated page, page properties stay exact, Sync never pushes secrets, and new users get a working default model. |
| `v3.96.1` | Ingest no longer leaves links to pages never written on Gemini 3.1 Flash Lite; hub linking no longer rewrites Related; the live job gets a 45-minute limit. |
| `v3.96.0` | A family of near-identical pages is one short walk: choose the page that stays, then decide on the others one at a time; A~B and B~C never prove A~C. |
| `v3.95.0` | Duplicates one decision at a time: the review desk with a server basis gate, Compare all remaining as one resumable job, and new ingest pages compared first. |
| `v3.94.0` | Re-ingesting or updating a page never overwrites: old text stays, new wording is added only when mostly new (threshold 0.5), and an identical source leaves existing pages byte-identical. |
| `v3.93.1` | Ingest folds no longer lose kept text; only a spelling variant redirects, and Jaccard folding is retired, after a digit and letter bug folded `phase-2-build` at 1.00. |
| `v3.93.0` | Wiki health is three lanes in plain words; quiet counts filter the candidate memo after a merge; the backend for the desk, Compare all and families landed dormant. |
| `v3.92.0` | Wiki health follows the press rule on its old layout: `shared/morph.js` keeps nodes across a paint, the control answers, outcomes and questions land on the row; free repairs run on press; a fixed-length atomic temp name. |
| `v3.91.1` | A merge no longer loses text: `page-merge.js` is the one composer for every delete-after-merge path, the kept page is the base, and `findLostLines` refuses a delete that would lose a line. |
| `v3.91.0` | "Find duplicate pages" finishes: remembered answers per domain, coverage, a relation prompt chosen by measurement, spelling-variant-only bulk merge checked by the server, and `isMergeableSlug`. |
| `v3.90.1` | The website assistant shows the Windows one-liner (a fix in the website's bridge and renderer), and llm-docs describe the Windows install tab; docs only here. |
| `v3.90.0` | Settings › MCP bridge in plain words (a copy deck implemented word for word, word audit, extended page contract), and a sync keeps running when you leave the Sync page (`sync-job.js`, `shared/sync-run.js`). |
| `v3.89.1` | "Use existing folder" on Linux opens the desktop's own folder dialog (zenity, kdialog or yad), and never shows macOS advice off a Mac. |
| `v3.89.0` | Settings › MCP bridge rebuilt from the Domain page's components (section kit + page contract), Install for me end to end, and Check entry, which runs only this app's own launch line. |
| `v3.88.1` | An MCP entry whose launch files are gone reads "needs an update" with the reason, never "connected" (Windows paths now judged too); Windows CI starts the bridge as Claude Desktop does. |
| `v3.88.0` | Settings › MCP bridge first redesign (four blocks, "agent apps"); the stale-bridge warning decided by tool-list signature + parent app instead of file mtimes; per-app fix lines; per-project saves. |
| `v3.87.1` | "Use existing folder" works on Windows: a native FolderBrowserDialog via absolute powershell -STA with a TopMost owner, plus a validated paste-a-path fallback on every picker failure. |
| `v3.87.0` | One-line Windows install (`irm …/install.ps1 \| iex`): no admin, a private pinned and hash-verified Node and MinGit, Start/Stop desktop icons, re-run = repair; Windows subprocess PATH fix; a gating CI job "Windows one-line install". |
| `v3.86.0` | One-click install of the My Curator MCP into Claude Desktop on Windows ("New on Windows"): writes only a single live, verified config candidate, refuses while Claude Desktop runs, PowerShell by absolute path; a Windows CI job gates releases. |
| `v3.85.0` | One-click install of the My Curator MCP into Claude Desktop, Cursor and Antigravity on macOS (status check, preview, backup, Remove/Restore); the MCP wizard retired; the narrowed "writes another tool's config only for its own entry" rule. |
| `v3.84.1` | The per-harness MCP registry corrected against each vendor's own source (goose's broken copy snippet fixed, Copilot `tools`, Codex `env`, verified paths) and data-only `installer`/`cli`/`verifiedOn`/`jsonc` fields: the groundwork for the one-click installer. |
| `v3.84.0` | Summaries stop piling up Key Takeaways (Phase-2 batch replies filtered to their own pages), link lists sort themselves by folder with a new Health "Summary link lists" fix, and a malformed summary now warns. |
| `v3.83.2` | Electron 43.5.0 → 43.8.3 in the desktop shell (eight advisories); built arm64 app launched isolated and checked through the DevTools protocol. |
| `v3.83.1` | Dependency security updates — nine packages (body-parser, multer, zod and others, three HIGH) via `npm audit fix` with no `--force`; Electron in `desktop/` left HIGH, fixed in v3.83.2. |
| `v3.83.0` | A complete `index.md`, kept complete — Wiki Health "Index gaps" with a user-triggered deterministic Rebuild index, every write path now adds a row for every page it touched, an ingest-prompt cap on the embedded index, and MCP `get_index` paged to read at any size. |
| `v3.82.1` | Dependency security updates (proxy-addr, @modelcontextprotocol/sdk; desktop http-cache-semantics) that turned the audit job red the day v3.82.0 shipped; 8 moderate electron-builder-chain findings left unfixed. |
| `v3.82.0` | The Claude 5.5 generation, a tier-aware money path, two-generation-old Claude models retired with a forward migration — and Chat's domain and model choices made honest after a user's second report. |
| `v3.81.1` | Dependency security updates (fast-uri, ip-address, multer, qs; desktop lockfile) that had turned the audit job red, and a real same-millisecond ordering bug in `toolsOf` behind the long-running `test-next-memory-projects` flake. |
| `v3.81.0` | An announced product always gets its own entity page, Chat stops guessing about how an ingest ran, and silent page redirects now warn — after a user's Haiku 4.5 ingest of an article announcing his own tool ("Trust Grader") produced concept pages but no entity, and Chat called it "an oversight in the instruction execution". |
| `v3.80.0` | "+ Add a tool" made usable — the two-line model-picker row, a way to remove a tool, and a setup guide per tool. |
| `v3.79.0` | Setup made understandable — after the maintainer fixed his own warnings on two projects only with long explanations: every to-fix line now says what is wrong, why it matters and exactly what to do (naming the file, the computer and the date); each fold shows how its things travel between computers (Personal Sync · the project's own git · set up on each computer); repository files and computers open in the right-side reader; and Session start's "Harness" becomes "Your tool's share". |
| `v3.78.0` | The Setup check, made legible and truthful — after the maintainer's 28 September review of v3.77.0's step 5: an Antigravity "could not be read" that only an app restart cleared, "3 computers" on a one-Mac project, a repository field nobody could explain, a Sync button whose scope was unstated, no way to add DeepSeek Harness or a custom tool, and a summary card and two wide tables that matched nothing else in the app. |
| `v3.77.0` | The Setup check — the app now shows, per project and per computer, whether multi-tool, multi-computer work is ready (tools, skills, hooks, the instruction block in CLAUDE.md/AGENTS.md, `.curator-project`, computers) — after the maintainer's 25–26 September live tests showed it works only when a list of preconditions holds; plus a hook activity log, doctor made truthful, four known defects fixed, and the older research articles brought up to date. |
| `v3.76.2` | Docs only — the multi-tool, multi-computer setup checklist (user guide §13d), a guide to writing a standing brief, the "one handoff or new ones?" FAQ, research articles brought up to the 25–26 September live tests, and a new research article, "The Context Engine" (Article 10). |
| `v3.76.1` | An agent conversation that is already open now re-reads the project context on "continue" — the maintainer's two-Mac test (S5, 2026-09-26) caught an open Antigravity conversation continuing from stale context after the other Mac had saved and synced. |
| `v3.76.0` | Seven improvements after the two-harness test plus a fresh app-wide truth audit (15 findings, 1 high — all fixed): per-tool agent instructions (measured), a save with no scope goes to the tool's own scope, first-class Antigravity support, stable domain colours and a "not checked" health mark, Settings › Trash with Restore, a responsive shell, and every docs screenshot regenerated from synthetic demo data. |
| `v3.75.0` | Delete one handoff (work-stream) from the app — typed, previewed, trashed, never by an agent — after the maintainer had to dig through folders to remove two test scopes by hand. |
| `v3.74.0` | Two agent tools on one Mac, made followable and safe — the maintainer's live Claude Code + Antigravity test (2026-09-25) drove a new menubar widget, one tool identity, a truthful "latest", and a warning plus a kept copy when one tool's save replaces another's. |
| `v3.73.0` | Delete domain and delete project are now server-confirmed and recoverable — type-to-confirm, a cross-process file lock, and the folder moved to `.curator-trash` instead of `rm -rf`, after the maintainer accidentally deleted the whole `projects` domain. |
| `v3.72.3` | A docs-only release: the user guide, the LLM-facing memory doc and the continuity skill now explain scopes — how to organise work-streams across machines and agent tools, a standing gap since v3.65.1. |
| `v3.72.2` | A lone Handoffs row could not be opened — fixed by binding the whole row, not just its ~56px name button, in `bindWorkStreamRows` and the Documents table's `bindFoundationRows`. |
| `v3.72.1` | The "true numbers" release — every number and state the app shows traces to true current data, an app-wide read-only audit (7 slices, ~85 findings) fixed here package by package: Context, Domains, Ingest, Settings and Sync. |
| `v3.72.0` | Chat — the section left behind for several releases — is overhauled and synced with the rest of the app: one list across all domains, a real page header, row actions and citations, with every number it shows traced to true data. |
| `v3.71.1` | Every remaining ⓘ in the app now uses the v3.71.0 explainer model, through ONE implementation — cutting the words behind them by about half per view app-wide. |
| `v3.71.0` | One explainer model for every ⓘ — treatment B — starting with Context and the six places a beginner lands with none. |
| `v3.70.1` | The per-document planner for the context-window meter, deferred out of v3.70.0 — each read-first document now its own segment on the meter, and a "Documents at start" fold that previews start-state changes before Apply. |
| `v3.70.0` | The context-window meter becomes the control panel of project context — the maintainer's own "key element that makes this app truly useful": people pick their window size, and a bar to scale shows the harness (their own estimate, hatched), The Curator's share, and free space, with The Curator's part enlarged layer by layer in tokens. |
| `v3.69.0` | One project can now hold documents written here, copied from a folder, mirrored from a folder and mirrored from GitHub — up to 8 sources, any mix — the maintainer's own decision after v3.68.0 ("we definitely need an option so we can add sources from local and from GitHub"). Manifest version 2 is written only when version 1 cannot express the mix, with up to 8 source groups per project including several GitHub repositories. |
| `v3.68.1` | A forward-compatible foundations reader ships BEFORE v3.69.0's manifest version 2 (mixed per-document sources), by the maintainer's own decision (D1): a machine one version behind must never corrupt, or be told to remove, a manifest a newer app wrote. `readManifest`/`validateManifest` recognise an integer `version` above 1 and return a new code, `manifest-newer`, with every write and read path refusing with the file's bytes unchanged. |
| `v3.68.0` | Answers the maintainer's own gap report: a project couldn't mirror what was already on GitHub without first adding a local copy, couldn't add a second file once it held one, and had no multi-select. Context step ① gained two doors — Add from this computer and Add from GitHub — each opening a checklist panel with select-all and per-file size limits. |
| `v3.67.2` | The maintainer's own v3.67.1 test feedback (2026-09-24): one app-wide toast, honest copy about where agent instructions go, a false "not on this computer" note removed from Context, and the Context ⓘ that blinked on every auto-refresh. |
| `v3.67.1` | v3.67.0 reached `main` and got tagged although its own release-branch CI had failed — the release chain printed the run's conclusion but never gated on it. |
| `v3.67.0` | "The right context, not all of it" — the maintainer's own principle, and the release's governing rule for every screen and every doc sentence: at the start of a session an agent gets its foundations, the last state and the standing brief; everything else is on demand; the magic is just enough. |
| `v3.66.1` | The menubar widget gets its own depth bars, held out of v3.66.0 until the maintainer could photograph the real menu. |
| `v3.66.0` | "Visual channels everywhere" — the maintainer approved a five-channel reading system for the whole app and the widget: identity dot (WHICH DOMAIN), freshness dot (HOW RECENT, tier), clock + age (HOW RECENT, words), depth bar (SIZE/SHARE vs a NAMED denominator), and TONE, newly named as its own channel — outcome only, never text colour. Binding parity rule: no widget-only fact — anything the menubar widget can show, the app must show too, since Windows and Linux users have no widget. |
| `v3.65.3` | The maintainer's production feedback on v3.65.2 — he saved a real fine-grained token and Test succeeded against a real repository — landed as five findings, answered by `docfix` and `sb` off `main`, with an orchestrator screen review that sent `docfix` back once. |
| `v3.65.2` | The maintainer asked one question — "what token do I need?" — while trying to use v3.65.1's GitHub-mirror arm, and it exposed a false promise: the Documents panel said "Add a read-only token in Settings," and no Settings surface had ever written `githubReadToken`. |
| `v3.65.1` | The maintainer's first hour on v3.65.0's Context view: "five different styles fighting each other, no continuity, no logic." Domains was "more or less polished"; a diagram he called correctly designed became the acceptance picture for this release. |
| `v3.65.0` | The maintainer read v3.64.2 by screenshot and asked one question of five: how are these the same? An ⓘ panel stopped at two thirds of the column; Domains and Context wore two different sidebars, two different overview cards and two different "live-state" treatments; step ③ Knowledge had no way to choose which wiki a project draws on. |
| `v3.64.2` | The maintainer looked at two screenshots and asked one question — how are these the same? The domain page drew its readings as a grid of stat cards under an OVERVIEW eyebrow with an ⓘ; the Project-context page drew the same idea as a three-cell mono strip with a lone ⓘ pushed to the right. |
| `v3.64.1` | The maintainer's first hour on v3.64.0: a chat answer vanished when you left the view, the domain page flickered on every switch and its sections could not be told apart, the Compile button was clipped off the bar and the ⓘ opened somewhere else, the Foundations fold reopened itself, and the capture meter said "no session" beside a save from 47 minutes ago. |
| `v3.64.0` | The rail becomes three places — Chat · Domains · Context — Ingest and Shared Brain move onto the domain page as hosted sections, Chat reads a project's own context, the first real harness measurement lands in the table, and the app learns to see a bridge process still running last week's code. |
| `v3.63.0` | The memory layer stops being asserted and starts being measured: a usage log that knows which harness called, a CLI that reads and writes project context with no MCP client, a GitHub mirror arm for foundations, the instrument that will grade a harness's reach, and an honesty meter admitting nothing has been graded yet. |
| `v3.62.0` | The Context view — the third part of "the right context at the right time": Agent memory becomes Project context, five unnumbered blocks become three numbered steps, and a document can be flagged so an agent is handed it without asking. |
| `v3.61.1` | The maintainer's first hour on v3.61.0: the Foundations chooser was cramped, the Mirror arm could not be used without knowing the trick, a tick threw you to the top of a fifty-row list, and a mirrored document could neither be removed nor its age read. |
| `v3.61.0` | The start-a-project flow: a project chooses where its canonical documents live, existing documents finally have a way in, the owner can write one in the app, every MCP tool can be exercised from the bridge page, and first run opens with two doors — plus the day the app's second audience was named correctly. |
| `v3.60.0` | The MCP became observable: a content-free usage log, a map of all 24 tools on the bridge page, and the menubar widget marks stale foundations. |
| `v3.59.0` | The foundations tier: canonical documents that travel with a project, readable from any harness in one call — the third layer of context, and the piece the context machine was missing. |
| `v3.58.0` | A user's video review: numbered answers that all said "1.", no way to copy an answer, a Compile caption that counted wrong, a Memory page that scrolled for a mile, and two copy controls the maintainer himself could not explain — plus the one rule for headings, ledes and ⓘ the app had been missing. |
| `v3.57.1` | The in-app updater gave up on one transient GitHub error and blamed the user's internet. |
| `v3.57.0` | The app started moving like one piece: a view change got a leaving phase, the reader's slide-in played for the first time, the Domains page list stopped collapsing on every switch, and two server costs nobody had measured with real keys came out. |
| `v3.56.0` | The brief editor's "too long" wall was showing on an 8 KB draft, the work-stream table showed everything, and a handoff was a document printed on the page instead of something you open. |
| `v3.55.0` | The Agent memory page becomes the command dashboard it was meant to be, freshness gets one colour scale across the app, and Ingest and Shared Brain stop sitting in a pocket at the left of a wide column. |
| `v3.54.0` | Settings, Agent memory and the sidebars were four design generations on one screen; now every section is built from one block, every button from one family, the main column uses the window, and the app starts reading as mission control. |
| `v3.53.1` | The redesigned Providers & keys screen closed its own folds and rows while a test ran, said nothing when the test finished, and hid which rows can build. |
| `v3.53.0` | A merge that resolved its siblings kept offering them; a model OpenRouter withdrew stayed "offerable" forever; and the Providers & keys screen was a sea of words the maintainer could not read. |
| `v3.52.0` | Measured first, then built: the saving discipline goes into the file the harness cannot skip, and the app hands it out beside the marker line. |
| `v3.51.0` | The menubar menu was a quarter of the screen again: the display cap had quietly become the data-fetch limit, and two machine copies of one work-stream could fill a whole group. |
| `v3.50.0` | The Domains screen became four sections instead of one page that ran together, the wiki list stopped hiding pages past 150, and memory pages joined the wiki list. |
| `v3.49.1` | The badge went red on a real advisory this time, and the version bump alone would not have closed it. |
| `v3.49.0` | A power user's video review of the redesign: the rail got names, the app got a home, the wiki came out from under the health report, and a search box stopped impersonating the composer. |
| `v3.48.1` | The "New project" action floated below the card it belonged to, and the maintainer's first hour on v3.48.0 reorganised his own domain into projects. |
| `v3.48.0` | A domain can now hold many projects, each with its own standing brief — and assembling it found two adapters that were silently answering about the wrong project. |
| `v3.47.0` | A chosen file could not be un-chosen, and the eighth article joined the research series. |
| `v3.46.0` | Drag-and-drop onto Ingest had never worked in the Mac app, the primary button wore a hairline frame at rest, the README badge had been red for two releases, and a second Curator over the same folder went undetected — five fixes from the maintainer's first days on v3.45.0. |
| `v3.45.0` | The model picker became a page a first-time user can read top to bottom, the context floor moved to the number the app actually needs, and the cohort token step stopped killing cohorts. |
| `v3.44.0` | The app started looking like a Mac app: phase 1 of the native design upgrade, every figure recomputed from the shipped values, and four rendered defects found only by looking. |
| `v3.43.0` | Shared Brain was driven end to end by a human-shaped run for the first time, and a contributor erased the admin in two clicks. |
| `v3.42.0` | The menubar widget became the instrument it was meant to be, the updater got a face, a quarter of the model picker turned out to be dead rows, and the first photograph of the finished menu settled four things nobody could prove offline. |
| `v3.41.0` | The old shell is gone thirty releases after "2 to 3", and taking it out found that 29 of its guards had been certifying a page nobody was served. |
| `v3.40.0` | The cross-process write lock never excluded anything, the MCP graph cache could not invalidate, and the MCP save response still raised the false alarm v3.39.0 fixed everywhere else — the correctness half of a six-area review. |
| `v3.39.0` | A save that lost nothing was being reported as an incomplete handoff, and the foundational document this project never had finally exists. |
| `v3.38.1` | v3.38.0 shipped as a tag with no installers, because the build's own load probe refused twice and could not say why — it reported a stopwatch running out in the same words as a dyld refusal. |
| `v3.38.0` | The widget stopped being a list and became a widget — and the release found that the previous one had been judged in the worst configuration it has, for reasons… |
| `v3.37.0` | The menubar widget got the graphics it was asked for, the menu stopped being a quarter of the screen, and — for the first time in six surfaces — somebody actually LOOKED at it before it shipped. |
| `v3.36.0` | The maintainer chose Check for Updates from the menu bar and was sent to a web browser, while Settings installed the update in place — two update paths that disagreed, both looking deliberate. |
| `v3.35.0` | The menubar widget — and the documentation agent found three defects in it by RUNNING the code, one of which made the feature's whole reason for existing inert. |
| `v3.34.0` | Two defects the maintainer had been living inside without knowing, plus the memory layer finally telling the truth about its own clock. |
| `v3.33.0` | The Mac app updates itself, because the previous release's answer to "update" was to open a web page and the maintainer's verdict on it was one word: *"terrible." |
| `v3.32.0` | Connecting sync destroyed four hours of the maintainer's working state, and the destructive step was a guard being ROUTED AROUND BY ITS OWN ERROR HANDLER. |
| `v3.31.0` | The Mac app stops being a folder and becomes something a person can download, install and run — and the release found that its own signature was worse than no signature at all. |
| `v3.30.0` | The Mac app stops being a plan and becomes a folder — and two agents found real defects in files they did not own, one of them in the release gate shipped hours earlier. |
| `v3.29.0` | Pushing to main WAS the deploy, and CI was a report card that arrived afterwards. This release makes the gate real. |
| `v3.28.0` | This file was costing 58,125 tokens per session again, the docs had drifted across three releases, and the privacy consent was one migration away from being silently forgotten. |
| `v3.27.0` | The app acknowledges a click, and Compile stops spending money silently — the last two findings from the v3.24.2 audit, and both agents refused part of what they were told. |
| `v3.26.0` | Three of this release's findings were WRONG as written, and the corrections are worth more than the fixes. |
| `v3.25.0` | The text ramp had already collapsed to two levels, and the app had spent releases routing around the broken rung rather than fixing it. |
| `v3.24.2` | This file was spending a third of every session before anyone typed, and the fix was to MOVE history rather than edit it. |
| `v3.24.1` | v3.24.0's ingest-continuity feature worked, and it was unreachable unless you already had the right domain selected. |
| `v3.24.0` | Markdown tables render, the Sync tab stops advertising a feature that has no backend and never had one, an ingest you walked away from can still be found… |
| `v3.23.1` | The Agent memory screen showed four-hour-old state while a twelve-minute-old save sat on disk — and the orchestrator's diagnosis of why was WRONG in the… |
| `v3.23.0` | Chat streams, and the model's thinking becomes visible work — and the release that measured it found the DEFAULT chat style returning an EMPTY ANSWER… |
| `v3.22.0` | The floating text under every title is gone — the maintainer's most-repeated complaint, and the previous attempt failed for a reason worth recording. |
| `v3.21.0` | The chat wait becomes a designed state instead of a spinner — asked for five times before it was built. |
| `v3.20.0` | The release that stopped the app rendering a MEASUREMENT and an EXPLANATION in the same voice — and the root cause was structural, not editorial. |
| `v3.19.0` | The release a single screenshot produced — a chat that could not be stopped, a rate limit that waited three minutes in silence because a header was… |
| `v3.18.0` | The release a maintainer's own week of real use produced — and then end-to-end testing found four money and trust defects the offline suite could not see. |
| `v3.17.3` | The release the maintainer's own first hour of real use produced — two UI defects he found, and a documentation sweep that discovered a wrong cost… |
| `v3.17.2` | The hygiene pass that found the merge doing something no document predicted — -X theirs does not discard a file, it SPLICES one. |
| `v3.17.1` | Production acceptance of the memory layer — and the release's own honesty fields were being dropped by every layer above the store. |
| `v3.17.0` | The memory layer — your brain, then your team's brain, then your AGENTS' brain: a working-state store an agent in a new session, harness, model or… |
| `v3.16.1` | The measurements were all correct and none of them reached the user at the moment they were needed. |
| `v3.16.0` | The model list stops being a hand-typed three and becomes the catalogue, filtered — and the user can promote one into the build lane by measuring it on… |
| `v3.15.1` | A money path that was LIVE, not latent — plus a credential guard nobody had supplied, and a test assertion that could not fail. |
| `v3.15.0` | OpenRouter — a third provider, open-weight models from smaller labs, and the discovery that a fact and its ABSENCE had been collapsed into one value in… |
| `v3.14.0` | The polish pass that closes Gemini + Anthropic model choice: which model builds your wiki, what each answer cost, and a promotional warning that would… |
| `v3.13.2` | The chat told you which model you PICKED, not which model answered — and it had been dead data since the picker shipped. |
| `v3.13.1` | The documentation for model choice — and four comments that had started asserting the opposite of their own code within hours of being written. |
| `v3.13.0` | Model choice, end to end — and it can only offer what has been measured. |
| `v3.12.0` | The data layer for multi-model choice — where a model cannot reach a user until it has been MEASURED — plus the composer's box-in-a-box, whose cause… |
| `v3.11.0` | The app froze for 15 seconds behind one button, and the "nothing happens then suddenly something happens" complaint turned out to be the opposite of… |
| `v3.10.1` | Two hazards disarmed BEFORE the release that would arm them — and the discovery that nothing in the suite could tell a live, correctly-priced model… |
| `v3.10.0` | The app stopped feeling flat when you click through it — and the fix is an ADOPTION gap, not a design gap. |
| `v3.9.2` | An accessibility defect on the one path where it is invisible to everyone who does not need it — and a guard for it that was decorative until it was… |
| `v3.9.1` | A P0 that made the safety net itself dead on arrival, two data-integrity defects, and the discovery that the three most-protected features had guards… |
| `v3.9.0` | CUTOVER — / now serves the redesign, with /old as an escape hatch. |
| `v3.8.0` | First-run guidance for /next, the last parity gap closed, a CI flake diagnosed to its mechanism — and a FALSE RETRACTION of a real security finding,… |
| `v3.7.0` | PARITY RELEASE — the six capabilities /next was missing, so cutover cannot ship a version where users LOSE features. |
| `v3.6.2` | Four recorded follow-ups, and what hunting them found: a GDPR erasure the app could certify without performing, a privacy flag that asked a question it… |
| `v3.6.1` | Two destructive defects users could reach today, a cutover landmine defused two releases early, and a documentation pass that found eight false claims… |
| `v3.6.0` | /next Ingest + Shared Brain + credential wizard, and four production bugs the work surfaced. |
| `v3.5.1` | Four fixes from the maintainer using v3.5.0 in production, plus repo hygiene. |
| `v3.5.0` | Track 7 Part II — raw-source retrieval. |
| `v3.4.0` | Cancel now really cancels — 334 s → 63 ms, measured. |
| `v3.3.1` | Batch ingest UX — four defects found by the maintainer in the first ninety seconds of real use, none of which three audit rounds or two live provider… |
| `v3.3.0` | Track 3 — batch ingest queue. |
| `v3.2.0` | Redesign Phase 2 — four real views behind /next, plus a symlink escape that could DELETE files outside the wiki. |
| `v3.1.3` | Redesign groundwork: a parallel /next shell, plus the two backend gaps the new UI needs. |
| `v3.1.2` | Dependency security pass — 10 advisories → 0, plus the one the version bump would have hidden. |
| `v3.1.1` | Shared Brain: a dead delta path revived, the data-loss hole that revival opened closed, and the sharedbrain* relicense. |
| `v3.1.0` | Track 1 Foundation — every user-data path now resolves through one module. |
| `v3.0.17` | Ingest progress honesty + three silent-data-loss fixes, from live use of v3.0.16. |
| `v3.0.16` | Ingest prompt caching + two data-loss fixes + sync hygiene. |
| `v3.0.15` | Housekeeping + safety release — the first of Phase A "quick wins". |
| `v3.0.14` | Compile to Wiki no longer shrinks the chat into a "second window" (community-reported UI bug). |
| `v3.0.13` | Chat model selector now mirrors SAVED Settings keys, not .env (community-reported correctness bug). |
| `v3.0.12` | Chat composer visual polish (two user-reported CSS bugs on the v3.0.11 composer). |
| `v3.0.11` | Chat composer redesign — per-chat model selector + Length dropdown (Claude-style composer, Curator theme). |
| `v3.0.10` | Chat response-style ordering fix + Markdown rendering (two user-reported polish items on the v3.0.9 work). |
| `v3.0.9` | Chat response-style control — Concise / Balanced / Detailed (Tier 2 of the chat-quality work; the user-adjustable "sensitivity" feature). |
| `v3.0.8` | Chat gives a focused answer instead of dumping the whole domain (community-reported; Tier 1 of 2). |
| `v3.0.7` | Chat no longer hard-fails with a misleading ingest error on a long question (community-reported). |
| `7b54fa2` | normalizePath catches any non-canonical folder |
| `a998741` | EISDIR crash + entity title-prefix deduplication (Pass A) |
| `7f0213d` | Existing filenames injected into LLM prompt + deduplication at scale |
| `147d113` | Related dedup by link target + blank-line injection fix |
| `643d3c5` | stripBlanksInBulletSections runs on every write, not just merges |
| `8f77d33` | injectSummaryBacklinks() added — bidirectional backlinks for all entities |
| `c1b6567` | Hyphen-slug dedup Pass B + folder-prefix auto-cleanup + truncation warning |
| `b56b2d3` | Hyphen-normalised resolution in injectSummaryBacklinks (talirezun → tali-rezun) |
| `f4cb825` | syncSummaryEntities() + CLAUDE.md dev guide |
| `7589a15` | Step 5c: normalize [[variant]] links in page content at write time |
| `132b769` | deduplicateBulletSections() safety net + result.pages dedup for multi-phase |
| `b2fa124` | injectBulletsIntoSection creates missing section; multiline regex fix |
| `181157f` | Underscore → hyphen slug normalization in writePage() step 1a |
| `f9665b3` | Cross-folder dedup (3b), expanded step 5c (Pass C prefix-tolerant), backlinks cover concepts/, writePage returns canonPath, ingest uses canonical paths… |
| `1f11c25` | Settings tab, onboarding wizard, auto-update, stop/restart fix, .curator-config.json |
| `v2.1.0` | Remove Stop button + /api/shutdown; server runs until quit; update rebuilds .app; build-app.sh |
| `f80b2db` | Absolute node path in AppleScript — fixes "node: No such file or directory"; process.execPath in restart; CURATOR_NO_OPEN prevents double browser tabs |
| `c5eddef` | Auto-refresh UI state after ingest, sync, and tab switches — domain stats, wiki tab, and dropdowns update without manual browser reload |
| `v2.3.0` | My Curator MCP — local stdio MCP server exposes 10 tools to Claude Desktop (7 retrieval + 3 graph-native: graph_overview, tags, backlinks). |
| `v2.3.1` | MCP response-budget correction. |
| `v2.3.2` | Auto-updater made crash-resilient. |
| `v2.3.3` | "Restart needed" detection across the UI. |
| `v2.3.4` | Ghost-domain fix after sync-delete. |
| `v2.3.5` | Subprocess-PATH fix for auto-updater and sync. |
| `v2.3.6` | Updater partial-success recovery. |
| `v2.3.7` | Accurate sync file counts in UI. |
| `v2.3.8` | Onboarding fixes. (1) install.sh was calling bash start.sh on a file that was removed in commit 6b0889c ("app lifecycle redesign") — fresh installs… |
| `v2.3.9` | Wiki Health "Fix" for missing backlinks now actually writes. |
| `v2.4.0` | Model-lifecycle safety net. |
| `v2.4.1` | Anthropic default switched from claude-sonnet-4-6 to claude-haiku-4-5 — Anthropic's low-cost tier, matching the cost profile of Gemini's… |
| `v3.0.6` | Shared Brain production hardening — Phase 5 (production test program) + two REAL adapter bugs the live tests caught. |
| `v3.0.5` | Shared Brain production hardening — Phase 4 (admin features; plan in the private SHARED-BRAIN-UPGRADE.md). |
| `v3.0.4` | Shared Brain production hardening — Phase 3 (UI/UX upgrade; plan in the private SHARED-BRAIN-UPGRADE.md). |
| `v3.0.3` | Shared Brain production hardening — Phase 2 (data-integrity + trust boundary; plan in the private SHARED-BRAIN-UPGRADE.md). |
| `v3.0.2` | Shared Brain production hardening — Phase 1 of the upgrade plan (surgical bug fixes; full findings + plan in the private SHARED-BRAIN-UPGRADE.md). |
| `v3.0.1-beta.27` | Compile-to-Wiki safety net + compile-specific error (Fix #2 of 2 for the compile-hang report). |
| `v3.0.1-beta.26` | Live-API CI gate made useful — transient provider outages no longer red the build (CI infrastructure; no app-code change). |
| `v3.0.1-beta.25` | Compile-to-Wiki no longer hangs then fails with "Gemini hit the output token limit (65536 tokens)" on large domains (community-reported bug — Fix #1 of 2). |
| `v3.0.1-beta.24` | One-click provider toggle (Settings → API Keys) — switch the active AI provider without re-pasting or deleting a key (community-reported UX gap). |
| `v3.0.1-beta.23` | User-facing System Check panel (Settings) — free local diagnostics + opt-in AI connectivity test + a "health"-wording overhaul. |
| `v3.0.1-beta.22` | Semantic-duplicate scan reachable again on structurally-clean wikis (community-reported regression, NOT from beta.20/21). |
| `v3.0.1-beta.21` | Test aggregator (npm test) + a class of latent test-isolation bugs fixed (audit Tier B, part 1). |
| `v3.0.1-beta.20` | Tier A security + hygiene bundle (from an external GLM-5.2 code audit, verified claim-by-claim before acting). |
| `v3.0.1-beta.19` | Personal Sync robustness + documentation overhaul (from a real cross-machine setup failure on Windows). |
| `v3.0.1-beta.18` | Two Health-UX fixes from first real beta.17 use on the 1000+ broken-link articles domain. |
| `v3.0.1-beta.17` | Health section UX overhaul — unified AI Maintenance for large & shared brains. |
| `v3.0.1-beta.16` | Bulk AI broken-link fixer (Health tab). |
| `v3.0.1-beta.15` | Five-fix bundle from a second community bug report (Anthropic Haiku user). |
| `v3.0.1-beta.14` | Anthropic large-output fix — Compile-to-Wiki + single-pass ingest now work on Haiku (responding to a community bug report). |
| `v3.0.1-beta.13` | Chat retrieval — three-layer upgrade for enumerate queries. |
| `v3.0.1-beta.12` | Ingest-report UX + documentation polish. |
| `v3.0.1-beta.11` | Five-fix bundle responding to a deep community-member bug report. |
| `v3.0.1-beta.10` | Last-ingest-date display bug + actionable updater error classifier. |
| `v3.0.1-beta.9` | In-depth ingest stress test + three pipeline quality fixes + new technical doc. |
| `v3.0.1-beta.8` | Concurrency safety + granularity-inversion fix + LLM truncation detection. |
| `v3.0.1-beta.7` | Phase 1 outline retry + actionable error message on JSON parse failure. |
| `v3.0.1-beta.6` | Accurate per-direction sync file counts. |
| `v3.0.1-beta.5` | Pending-sync badge in the navbar. |
| `v3.0.1-beta.4` | Clearer Curator-vs-upstream error messages. |
| `v3.0.1-beta.3` | Health hyphen-variant scanner hotfix — completes the v3.0.1-beta.2 work. |
| `v3.0.1-beta.2` | Honorific-with-period dedup hotfix. |
| `v3.0.1-beta.1` | Ingestion accuracy fixes (responding to community feedback). |
| `v3.0.0-beta.1` | Shared Brain — Phase 4 (USER-FACING beta). |
| `v2.8.0` | Shared Brain — Phase 3 infrastructure (NOT user-facing). |
| `v2.7.1` | Auto-update restart hotfix. |
| `v2.7.0` | Shared Brain — Phase 2 infrastructure (NOT user-facing). |
| Phase 1 ✅ | Shared Brain — Open Questions resolved. |
| `v2.6.0` | Sync tab UX redesign — Phase 0 of Shared Brain rollout. |
| `v2.5.8` | Skill upload hotfix — strip XML-shaped placeholder from description. |
| `v2.5.7` | My Curator Claude skill — packaged playbook for the MCP. |
| `v2.5.6` | Documentation consolidation. |
| `v2.5.5` | MCP compile_to_wiki link grounding. |
| `v2.5.4` | MCP serverInfo title. |
| `v2.5.3` | MCP stdout pollution hotfix. |
| `v2.5.2` | MCP write tools — read+write surface for Claude Desktop. |
| `v2.5.1` | Health dismissal persistence. |
| `v2.5.0` | Conversation Compounding (Stage 1). |
| `v2.4.5` | Phase 3 of AI Wiki Health — semantic near-duplicate detection. |
| `v2.4.4` | Phase 2 of AI Wiki Health — ✨ Ask AI button on orphan rows. |
| `v2.4.3` | Phase 1 of AI Wiki Health — ✨ Ask AI button on review-only broken-link rows. |
| `v2.4.2` | API-key UX: last-saved-wins + per-field Disconnect. |
