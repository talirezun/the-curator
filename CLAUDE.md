# The Curator — Development Guide

This file exists so any new Claude session can immediately understand the project state, architecture, known issues, and active design decisions without re-reading git history or debugging from scratch.

**It is deliberately short** (2026-09-23: 196,197 bytes → about 31,600). It is auto-loaded into every Claude Code session in this repo, so it carries what a session needs at the START — what the project is, where state lives, the map, one line per standing rule — and points to the full text of everything else. Nothing was deleted: the full text moved **verbatim** into [`docs/dev/`](docs/dev/README.md) and [CHANGELOG-ARCHIVE.md](CHANGELOG-ARCHIVE.md). **Before you change anything a rule below names, open the file it points to and read the whole paragraph** — the one-liners are pointers, never the record.

---

## What This Project Is

The Curator is a local Node.js web application that ingests text sources (PDF, MD, TXT) and automatically builds an interconnected knowledge wiki. The wiki is stored as plain markdown files, readable by Obsidian as a visual knowledge graph.

**Core loop:**
1. User drops in a source → LLM reads it → writes wiki pages (entities, concepts, summary)
2. Each subsequent ingest updates existing pages instead of duplicating them
3. Obsidian reads the same files → renders a graph where nodes are entities/concepts, edges are `[[wikilinks]]`

**Philosophy:** Compiled knowledge (persistent wiki), not retrieval (RAG). The wiki compounds with every ingest.

## Working state

This repository's working state lives in The Curator (project `projects/curator`, see
`.curator-project`). Make your first action of every session, before you read code or run
anything, a call to the my-curator MCP tool `get_project_context` with project "curator",
and call it again when the user says continue or resume. Follow the agent instructions it
returns: they say how to read the brief and handoff and how to save. If the my-curator
tools are missing, tell the user to open The Curator: Setup › Connect your AI agent.

## Model tiers for delegated work

- **Fable 5.2** (`claude-fable-5-2`, Agent tool `model: "fable"`): truly complex audits — independent reviews, security and data-safety audits, proven repros. Replaces Fable 5.1 from 2026-11-14.
- **Newest Opus** (Opus 5.5, `model: "opus"`): complex builds and read-only design passes. **Sonnet**: mechanical work.

## Where the rest lives — open by name, on demand

| File | What it holds |
|---|---|
| [docs/dev/decisions-app.md](docs/dev/decisions-app.md) | Full text: product shape and UI (the six design rules), app lifecycle, models/keys/money, security and paths, tests and CI, the Shared Brain workstream, the Chat-modes roadmap pointer, benign GitHub behaviours |
| [docs/dev/decisions-knowledge.md](docs/dev/decisions-knowledge.md) | Full text: wiki write pipeline and Health, ingest, chat and compile, sync and Shared Brain invariants |
| [docs/dev/decisions-agents.md](docs/dev/decisions-agents.md) | Full text: the My Curator MCP and the memory layer (working state) invariants |
| [docs/dev/wiki-pipeline.md](docs/dev/wiki-pipeline.md) | Key functions (`files.js`, `config.js`), the ingest pipeline flow, known LLM compliance failures, the post-ingest checklist, wiki file conventions, Obsidian graph setup |
| [docs/dev/directory-map.md](docs/dev/directory-map.md) | The full annotated directory map |
| [docs/dev/operations.md](docs/dev/operations.md) | Environment & config (keys, provider selection, default models) and the scripts reference (tests, repair scripts, `build-app.sh`) |
| [docs/dev/release-index.md](docs/dev/release-index.md) | One line per archived release; the full rows are in [CHANGELOG-ARCHIVE.md](CHANGELOG-ARCHIVE.md) |

---

## Directory map (condensed — full annotated map: [docs/dev/directory-map.md](docs/dev/directory-map.md))

```
bin/curator.js       — `my-curator`, the neutral CLI (never a bare `curator`: Elastic owns that bin)
src/cli/             — CLI subcommands: context · save · hook · install-hooks · doctor · resolve.
                       A SECOND LOCAL CLIENT of the store; no route calls it
src/brain/           — all logic. ingest.js · files.js (writePage) · compile.js · llm.js · chat.js ·
                       health.js · sync.js · config.js · paths.js (every user-data path) ·
                       working-state.js (the memory-layer store) · sharedbrain*.js · mcp-*.js ·
                       context-framing.js · reading-plan.js · ai-jobs.js / ai-run.js
src/routes/          — Express endpoints, one file per area (ingest, chat, compile, wiki, health,
                       domains, sync, config, memory, mcp, diagnostics, sharedbrain, …)
src/public/next/     — vanilla-JS frontend, no build step: app.js (shell + rail), views/*,
                       shared/* (overview, sidebar, monitor, depth-bar, listbox, markdown, …; the
                       kit: format, status, notice, row, tabs, table, object-page, verbs),
                       views/projects/ (the Projects page: model.js + page.js, on the kit).
                       Dev-only kit page: src/dev/kit/, served only with CURATOR_KIT_PAGE=1
mcp/                 — the My Curator MCP server (stdio). tools/index.js's `tools` array is the
                       authoritative tool list; storage/local.js is its path chokepoint
desktop/             — the Electron Mac app
skills/              — the Claude skills (my-curator, curator-continuity) + build.mjs
scripts/             — test suites (run-tests.js is the manifest), release.js, repair scripts
domains/<domain>/    — user data: CLAUDE.md (domain schema) · raw/ (gitignored) ·
                       wiki/{entities,concepts,summaries,index.md,log.md} · state/ (working
                       state, SYNCED) · conversations/
docs/                — user docs; docs/spec/working-state-v1.md is the PUBLIC on-disk format;
                       docs/dev/ is this guide's moved full text
llm-docs/            — self-contained markdown written for language models (the website assistant)
```

---

## Standing rules — one line each, full text behind the link

### Product shape and UI → [decisions-app.md#product-shape-and-ui](docs/dev/decisions-app.md#product-shape-and-ui)
- No vector DB / embeddings: chat retrieval is query-driven in `chat.js` within fixed budgets (60 KB content, 12 KB catalogue, 50 pages).
- No React/Vue, no build step. The rail is Home · Your brain · Team's brain · Agents' brain, then Backup · Pro · Settings; names ONLY from `shared/brains.js`; Ask and Add are tabs/buttons, not rail views. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- The six design rules bind every view (`renderOverview`, one heading rule, step-body rule, `renderMonitor`, `identitySlotClass`/`domainIdentityClass`, `renderDepthCell`), plus the shared kit (`shared/format.js`, `status.js`, `notice.js`, `row.js`, `tabs.js`, `table.js`, `cur-fold`, `object-page.js`, `verbs.js`). → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- A warning, a cost or an outcome never sits behind a chevron (v3.16.1).
- JSON mode for ingest, text mode for chat. UI auto-refreshes after every mutation.
- Setup is ONE right-side, non-modal, dismissible panel ("Setup · N left", v4.17.1: what Setup can fix on THIS computer, red › amber › grey, one answer for the head, the rail and Home — `views/setup/left.js`) and the ONLY place that sets anything up (v4.17.0; pages show, Setup does): counts are per computer ("What you came for" decides which sections count), no Home Setup chip, and a not-ready required section is a Home Needs-you row with **Fix in Setup**; one word per state ("Needs you"; "To do" retired), "this computer", never "this Mac"; opens on first launch for NEW users only (config keys, never `.env`); writes nothing when it opens. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- No `--text-dim` token; use `--text-2`. Undefined `var(--x)` fails silently — `test-css-tokens.js` guards it.
- Settings is one object page with FOUR tabs (General · AI model & keys · Knowledge folder · Trash), no sidebar (`noSidebar: true`), preferences only: no Agents tab, no Show Setup, no second Pro switch or theme. What an agent harness needs is ONE chapter (user-guide §5b); every other doc points to it. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- One control per action per screen, mechanically (v4.17.0, A25): `test-one-control-per-action` (G1 two controls or doors for one action, G2 one control type per label, G7 one medium primary) renders the real views in Simple and Pro; `test-kit-adoption` (G3) is a ratchet over hand-written buttons, inline styles and private row classes; allow-lists only shrink. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- The boot guard lives in `index.html`, not `app.js`.
- ONE Pro switch (`uiDetail`, `shared/pro.js`; this computer only): two layouts, one data model — a warning, cost, refusal, confirm or outcome is NEVER Pro-only; every task finishes in Simple (`test-pro-guard.js`, `data-never-pro`). → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- **"Agent harness" everywhere, Simple and Pro** (owner P6-D0): the app an AI agent runs in, glossed on first use; "tools" means only the MCP tools; read-first words are Always read / When needed / Hidden; on-disk and API names unchanged. → [full](docs/dev/decisions-app.md#product-shape-and-ui)

### App lifecycle → [decisions-app.md#app-lifecycle-install-and-update](docs/dev/decisions-app.md#app-lifecycle-install-and-update)
- No Stop button and no `/api/shutdown`; the server runs until quit. Restart uses `process.execPath`.
- Auto-update = `git fetch` + `git reset --hard origin/main` + `npm install` + `build-app.sh`; `main` auto-updates real machines.
- Absolute node path embedded in the AppleScript; `install.sh` auto-provisions Node and git.
- Plain semver, no pre-release suffixes.
- GitHub's release list is read only by `fetchReleaseList()` (route and desktop resolver): 8 s for the answer, then 15 s for the body; a body that does not arrive in full is a network failure ("try again"), `unexpected-response` only for a parsed wrong shape; `per_page=10` (v4.2.2).
- Windows app (v4.0.0): NSIS per-user `.exe`; `.curator-bundle` is the ONLY bundle signal on win32 (packaged app without it refuses to start); updates by a verified silent installer, never electron-updater. → [full](docs/dev/decisions-app.md#app-lifecycle-install-and-update)

### Models, keys and money → [decisions-app.md#models-keys-and-money](docs/dev/decisions-app.md#models-keys-and-money)
- API keys are UI-first: `.curator-config.json` beats `.env`.
- One LLM chokepoint, `generateText()`; the build model is chosen explicitly (last-saved-wins retired, `ACTIVE_PROVIDER_DERIVED`); fallback chains escalate FORWARD in time and every rung is priced.
- `getProviderInfo` falls through to whichever provider has a key — never infer the provider from a label; assert the resolved one.
- A TIERED price (`claude-haiku-5-5`) is charged per call by `priceUsageUsd` and estimated by `estimateCallRates` — never read a flat `getModelPrice` into a cost; Anthropic offers the current generation + the one before, and a retired pick moves FORWARD (`RETIRED_MODELS`).

### Security, credentials and paths → [decisions-app.md#security-credentials-and-user-data-paths](docs/dev/decisions-app.md#security-credentials-and-user-data-paths)
- The server binds 127.0.0.1 only, with a cross-origin guard on mutating requests and a Host-header guard on all.
- Credential files are written 0600 and atomically; any new secret file joins the startup sweep.
- Every user-data path resolves through `src/brain/paths.js`; bundle detection is POSITIVE and fail-safe (unrecognised ⇒ repo mode).
- Check entry (`POST /api/mcp/install/check-entry`) runs only this app's launcher or this app's own `node` (REALPATH of `process.execPath`) + THIS install's `mcp/server.js` (`vetEntry`); never the entry's `env`; body `{id}` only. → [full](docs/dev/decisions-app.md#security-credentials-and-user-data-paths)
- Git runs ARGV-ONLY: `git()` in `sync.js` is `execFile` with an argument array and refuses a string, so no folder name, URL or token is ever read by a shell (v4.1.2).
- A settings file (`.curator-config.json`, `.sharedbrain-config.json`) that exists but cannot be read is NEVER overwritten: a 0600 copy `<file>.unreadable-<sha12>` is kept, every write is refused `config_unreadable` (409), and only the user's Start fresh sets it aside (v4.1.2).
- The Setup installer is the ONLY writer of another application's files (owner-approved 2026-12-11): on the person's press, after a preview, only its own MCP key / skill folders / CLAUDE.md section; backup first, compare-and-swap, undoable 30 days; never a hook, never a commit; its one unpressed write is the daily prune of its own 30-day-old backup copies (`config-backup-prune.js`). → [full](docs/dev/decisions-app.md#security-credentials-and-user-data-paths)

### Tests and CI → [decisions-app.md#tests-and-ci](docs/dev/decisions-app.md#tests-and-ci)
- `npm test` = offline suites only (manifest: `scripts/run-tests.js`); every new suite goes in its OFFLINE or LIVE array. Live suites retry once and report transient provider errors as inconclusive.
- Isolate a suite's domains dir with `__setDomainsDirOverride()`; anything that spawns a server uses `CURATOR_TEST_USER_DATA_DIR`. `npm test` never touches a real credential file.
- Assert behaviour, not the presence of a line of source; give a clever test a dumb cross-check; prove a guard by MUTATION.
- An e2e press that stands for a user's click hit-tests with real pointer events at coordinates (`elementFromPoint` + CDP mouse events), never `el.click()` (v4.5.0: every mouse press in a chat answer was dead with npm test and e2e-chat green).
- System Check is read-only with respect to user data.

### Wiki write pipeline and Health → [decisions-knowledge.md#wiki-write-pipeline-and-health](docs/dev/decisions-knowledge.md#wiki-write-pipeline-and-health)
- Ingest, compile and the MCP's `compile_to_wiki` share ONE page-composition path, `writePage`; `health.js` is a SECOND, independently guarded write surface (`resolveInsideWiki`).
- `writePage()` returns change records; `syncSummaryEntities` and `deduplicateBulletSections` are idempotent and always safe; `normalizePath` special-cases `index.md` and `log.md`.
- Compile is deterministic and idempotent by slug, and never regenerates `index.md` through the LLM.
- Every write path (ingest, compile, `compile_to_wiki`) calls `ensurePagesInIndex` for EVERY page it touched that `index.md` lacks; only Health's previewed, deterministic **Rebuild index** (`indexDrift`) repairs the rest. → [full](docs/dev/decisions-knowledge.md#wiki-write-pipeline-and-health)
- AI Health is READ-ONLY; the semantic-duplicate scan is opt-in, cost-gated and capped; a merge that DELETES requires a preview first.
- Every Health write copies each changed file first (`health-undo.js`; a failed copy stops the write), outside `domains/`, never synced; Recent changes undoes all-or-nothing for 30 days on THIS computer; no undo over the MCP. → [full](docs/dev/decisions-knowledge.md#wiki-write-pipeline-and-health)
- Find duplicate pages remembers answers per domain outside `domains/` (`duplicate-checks.js`), bound to pages, model, prompt and openings; batch merge is server-checked: a remembered high-confidence answer AND `isSpellingVariant`; `isMergeableSlug` is the one test for candidates and merge.
- Every merge that deletes a page composes through `page-merge.js`: the kept page is the base, the rest moves verbatim under `## Merged from <slug>`, and `findLostLines` refuses a delete that would lose a line.
- Wiki health keeps its nodes across a paint (`shared/morph.js`) and follows the press rule: the pressed control answers, nothing above moves, focus never lands on `body`; `scripts/e2e-wiki-health.mjs` holds the thresholds. → [full](docs/dev/decisions-knowledge.md#wiki-write-pipeline-and-health)
- Wiki health is ONE list on the domain's Health tab: the ring counts PAGES from the same scan (`health-model.js healthTally`), one row shape with ONE button, details in the drawer. → [full](docs/dev/decisions-knowledge.md#wiki-write-pipeline-and-health)
- The review desk shows both pages by default; a merge's gate needs the comparison visible 500 ms and a matching server `basis`. Compare all is one resumable job across domains that recovers PAUSED and stops at 120% of its confirmed spend.
- A family on the desk is a walk: the page that stays, then one decision per page through the same gate; A~B and B~C never prove A~C, and the screen says when the AI never compared two pages.
- Every deleting Health route verifies its claim on disk; frontmatter is preserved byte-for-byte; repairs never edit code fences, `.trash` or `.obsidian`; Sync never pushes credential-shaped files; every server a test starts sets `CURATOR_NO_OPEN`.
- Health dismissals are persistent, synced, and offered only on review-only rows. Domains are siloed by default.
- A summary lists entities under "Entities Mentioned" and concepts under "Concepts Introduced or Referenced" — the page's FOLDER decides; Health's `summaryLinkSections` fix is guarded by `summaryTidyGuard` (never writes unless link targets and all other lines are unchanged). → [full](docs/dev/decisions-knowledge.md#wiki-write-pipeline-and-health)

### Ingest → [decisions-knowledge.md#ingest](docs/dev/decisions-knowledge.md#ingest)
- The batch prompt's stable prefix must be byte-identical across batches, or caching silently costs more.
- An ingest checks it can write BEFORE its first paid call (`assertIngestCanWrite`) and never throws a paid result away after it; text sources are decoded by `decodeTextBuffer`, `raw/` keeps the original bytes. → [full](docs/dev/decisions-knowledge.md#ingest)
- An ingest fold redirects only a spelling variant (`isSpellingVariant`) and goes through the same no-lost-line guarantee; Jaccard folding is retired.
- Exact-name reuse never overwrites: old text stays and new wording is added only when mostly new (threshold 0.5, notice on drop); a source with the same sha256 already completed leaves existing pages byte-identical.
- The `index.md` embedded in the outline and single-pass prompts is capped at `INDEX_PROMPT_BUDGET_CHARS` (150,000) by `indexForPrompt`, inside the builders; under the cap the prompt is byte-identical, nothing the model produced is dropped. → [full](docs/dev/decisions-knowledge.md#ingest)
- If the pipeline drops, redirects or renames anything the model produced, a user-visible warning says so; repeated warnings aggregate at one chokepoint (except near-duplicates and trunk pages).
- `parseJSON` is lenient — validate its output, never truth-test it; fix a shape bug on every path that consumes it, the first-running one first.
- A broken-link rate from one run is noise, not a gate.
- Phase-2 batch replies are filtered to the pages that batch was asked for (`filterBatchReply`); a summary lacking title, source or takeaways warns (`summaryShapeWarning`); a colliding summary slug gets a hash suffix (`resolveSummaryPath`). → [full](docs/dev/decisions-knowledge.md#ingest)
- The batch queue lives outside `domains/`, runs strictly sequentially, decides duplicates at create time, and recovers PAUSED — nothing auto-starts spend.
- A hard-data source naming existing pages is shown a bounded excerpt of their current facts (`existing-facts.js`, ≤ 4,000 chars, in the batch PREFIX) and adds only new or changed facts; prose and empty domains stay byte-identical. → [full](docs/dev/decisions-knowledge.md#ingest)

### Chat and compile → [decisions-knowledge.md#chat-and-compile](docs/dev/decisions-knowledge.md#chat-and-compile)
- Intent routing classifies the ASK (`extractAsk`); response style is orthogonal to intent; chat truncation is graceful and the MAX_TOKENS message is context-neutral.
- Chat Markdown is escape-first, allow-list-only (`shared/markdown.js`).
- The per-chat model selector is CONFIG-scoped, never `.env`.
- Compile has a `full → concise → summary-only` ladder that escalates only on output-limit or parse failure; its outcome is a thread card, never a fixed panel.
- Conversation IDs are UUIDs validated at the route. Conversations are gitignored in the app repo but synced with the wiki — by design.

### Sync and Shared Brain → [decisions-knowledge.md#sync-and-shared-brain](docs/dev/decisions-knowledge.md#sync-and-shared-brain)
- Synthesis treats contribution payloads as a trust boundary; identity comes from the storage path; `shared-*` mirrors are read-only everywhere.
- The admin token is shown ONCE; GitHub APIs are eventually consistent — never read-after-write on a correctness path; a truncated tree THROWS.
- A prior version is content or `null`, never `''`; pages that never reached the collective are never diffed.
- `push()`, `pull()` and `setup()` all guard their commit.
- An existing `shared-<slug>` folder without `CLAUDE.md` that holds files is never adopted as a mirror; `POST /save` never adds or changes an admin token on an existing connection (only creation sets one, only rotate changes it) (v4.1.2).
- The knowledge folder cannot change while Sync is connected (routes refuse `sync-connected`); `push()`/`pull()` refuse `folder-changed` unless the folder matches `curator.workTree`; a failed connect leaves the install as it found it. → [full](docs/dev/decisions-knowledge.md#sync-and-shared-brain)
- Sync asks before it deletes: a push or pull deleting more than 5 files, a whole domain, or ≥3 files over 10% is refused with a confirm token bound to that exact set (`sync-deletions.js`). → [full](docs/dev/decisions-knowledge.md#sync-and-shared-brain)
- Never overload the computer (v4.17.1, R2): every git child goes through `git-limit.js` (≤ 3 at once, slow-machine brake, counter at `/api/diagnostics/spawns`); a kept reading (Sync status, git facts) is single-flight and keyed by a stat fingerprint + the write epoch, never stale past one poll; no suite writes the real app log (`CURATOR_TEST_LOG_FALLBACK_DIR`). → [full](docs/dev/decisions-knowledge.md#v4171--never-overload-the-computer-owner-rule-r2-package-cpu)
- Record files (`.raw-manifest.jsonl`, `.health-dismissed.jsonl`, `log.md`, state journals) are re-merged after git's merge as a three-way set of records (`sync-records.js`, `reconcileRecordFiles`), never `-X theirs` and never `merge=union`; wiki pages and `index.md` are never listed.

### The MCP → [decisions-agents.md#my-curator-mcp](docs/dev/decisions-agents.md#my-curator-mcp)
- The MCP is a full read+write client of the SAME brain functions; count tools from `mcp/tools/index.js`, never from prose.
- Every mutating tool calls `refuseIfReadonly()`; tools that write WIKI pages also call `invalidateGraph()`; the working-state writers (`save_working_state`, `save_project_brief`, `save_foundation`) deliberately do NOT. Derive each list from the call sites. → [full](docs/dev/decisions-agents.md#my-curator-mcp)
- Any `src/brain/` module reachable from `mcp/` must never write to stdout (diagnostics go to stderr).
- `get_index` is paged (≤ 60 KB per reply; views `index` and `pages`, `type`, `slugs`); a small index with no arguments stays byte-identical markdown. `indexDrift` is app-only over MCP.
- Responses are budgeted in tokens (400 KB cap, progressive trim); path traversal is refused at `resolveInsideBase()` and at the tool arguments.
- The usage log is content-free, outside `domains/`, and nothing branches on `clientInfo`.
- The agent instructions are four separately pinned paragraphs (the first frozen, sha-pinned), delivered by `get_project_context` as `agent_instructions` (v4.17.1); a project's CLAUDE.md / AGENTS.md holds only the short section (`SECTION_TEMPLATE`), and an update keeps the person's own words.
- The skill and the tool descriptions are the two canonical sources of MCP behaviour rules — change both; no `<placeholder>` in a skill description.

### The memory layer → [decisions-agents.md#memory-layer-working-state](docs/dev/decisions-agents.md#memory-layer-working-state)
- State SUPERSEDES, knowledge ACCUMULATES: `state/` never goes through `writePage`.
- The `<machine>` path segment is load-bearing for sync safety; one writer per FILE, with matching provenance. The app never writes tiers 2–3; the brief (tier 1), curator-owned documents (tier 0), `readFirst` and `knowledgeDomains` are the app's legitimate writes.
- Saves are complete, overwrite, and are trimmed-and-disclosed rather than refused. A hook never composes a handoff.
- A GitHub read token is read from a FILE the caller names, never from a request body; freshness is never compared over the network on a read.

---

## Ship discipline

- The app is in production and `main` auto-updates real machines: every offline suite green before every commit, and technical + user docs change in the same release as the behaviour.
- The repo is PUBLIC: no credentials, no personal data, no internal working documents (the `.githooks/` pre-commit refuses them), no absolute home paths.
- Releases go through `scripts/release.js` (see [CONTRIBUTING.md](CONTRIBUTING.md)): land the work on `main`, write the release's FULL row at the top of the table below, leave the `- **Version:**` line alone, then `node scripts/release.js X.Y.Z --dry-run` and `--yes`.

---

## Git History of Major Fixes

**This table is this project's memory.** The **1 newest release** is below in full. Every earlier release — **287 rows**, back
to `v2.4.2` — is preserved
**byte-for-byte** in **[CHANGELOG-ARCHIVE.md](CHANGELOG-ARCHIVE.md)**, and indexed one line each in
**[docs/dev/release-index.md](docs/dev/release-index.md)**. Nothing has been deleted or
shortened; the older rows have only moved out of the auto-loaded file.

**The row cap is 1** (`const CAP` in `scripts/test-changelog-completeness.js`; lowered from 6 on 2026-09-23 because six rows alone measured 39 KB, then from 3 on 2026-12-12). A release adds its own row; when the table is AT the cap, the release first moves the OLDEST row to the top of CHANGELOG-ARCHIVE.md's table byte-for-byte, adds that row's one-line index entry at the top of `docs/dev/release-index.md`, and updates the three counts (here and in the archive's header). `npm test` and `release.js` both refuse a second row.

**Read the newest rows first** — they carry the measurements and the *KNOWN AND
UNFIXED* items most likely to still be live. Then, before you change anything
with a history (a guard, a prompt, a fallback chain, a money or write path),
find it in the index and **open its full row in the archive**. An index line is
a pointer, never the record: a row that reads like noise is very often the only
surviving explanation of why something is the way it is.

| Commit | What it fixed |
|---|---|
| `v4.18.0` | **Several agent harnesses, one plan, one or several computers: Orchestrate a project (a Spec, an orchestrator and workers, a Tasks tab), Home's "Who is working where" alive, task-based continuity, a fast lane that keeps your computers' handoffs in step beside Backup, Remove from this computer, and the owner's production findings P1–P15 from v4.17.1 answered.** **Why.** The owner's v4.18.0 scope (2026-12-14): one person, many agent harnesses, one OR several computers (Team projects wait for v4.19.0); the rule was add as little as possible, reuse what exists, never double anything, with Home's "Who is working where" as THE overview. Answers Q1–Q7: tasks read In progress / Canceled (the glossary's words); no agent rename; while orchestration is on the first tab reads Tasks; roles travel by Backup; blocked shows ◆ at once; the lane ships for everyone after the explicit "Keep your computers in step?" press; the check-in cost is measured before a cheap check-in tool is added. The owner also tested live v4.17.1 on his MacBook, Windows PC and Mac mini and sent findings P1–P15 (layout, doubled and coded warnings, a need that reads as a contradiction, one answer per file, a never-used agent counted as a need, the terminal Claude Code mistaken for the Claude app's Code tab, a Mac mini that showed a need nothing could resolve), which are folded in. **What.** (1) **Orchestration** (`src/brain/spec.js`, `orchestration-view.js`, working-state.js): a project's plan is one `SPEC.md` (versioned, task lines with an assignee and a reviewer), written ONLY by the orchestrator through the new MCP tool `save_spec` (25 tools, 17 read and 8 write); workers report on their tasks through a `tasks` field on their ordinary saves, and a worker's own scope is refused `not-orchestrator`; the role is the owner's record in `project.json` (written by Setup's "Orchestrate this project" flow, with Change who plans carrying the Spec to the new orchestrator via `inherited_from`), never inferred from a Spec alone; `get_project_context` hands each agent its tasks and the handoff of the last save tagged with a task (`your_tasks`), and with orchestration off the reply is byte-identical to v4.17.1; two orchestration paragraphs join the agent instructions (neither names an agent harness). (2) **The Tasks tab** (Simple list, Pro Board, a task drawer) and Setup's **Orchestrate this project** flow; Home's **Who is working where** is alive (presence from the agents' saves, once-only arrival events, one 1.1 s ease-in-out Web Animation in `motion.js`, none under reduced motion). (3) **The fast lane** (`lane.js`, `lane-read.js`): each computer sends only its OWN state folders to its own branch `curator-state/<machine>` of the Backup repository beside Backup and receives the others into a read-only cache, so a handoff or task report reaches the other computer in about 2 minutes (the tick runs about every 90 s while the app is open and never during a Backup); off until the person presses **Keep them in step** (Setup › Add this computer, step 1, after Backup is connected), reversible by **Turn off** on the one quiet line in Setup › Backup and cleared at Disconnect; it never touches the work tree, the index, `main`, FETCH_HEAD or another computer's files, needs git 2.29 or newer, and reads and writes only through `laneGit` / `laneFetch`; ONE read chokepoint (`resolveStateRead`) serves every presence, travel, orchestration and context read; a lane copy is used only when it is newer than the local copy AND continues it (line endings ignored), and only an explicit deletion record hides a pair; a stopped lane is a Needs-you row with its reason and one door in Simple and Pro, and a restart flow with a preview (`/api/sync/lane/restart`) clears an identity conflict that has one writer. (4) **Remove from this computer** (P8b): ONE red outline control on an agent harness's item in Setup, Connect's exact reverse through the same installer: `claude mcp remove --scope user`, `agy mcp remove` or the JSON writer, the Claude app's JSON writer, Codex's exact TOML cut, OpenCode's offset edit; it removes only The Curator's MCP entry (and the skill folders no other connected harness reads), after a preview, with a backup, compare-and-swap and one Undo for 30 days in Recent changes; a removed harness is not connected, dim and not counted; a custom harness gets one line, not a control. (5) **Findings P1–P15**: P1/P6 the "Keep it on this computer only" row and the instruction-files card no longer overflow (e2e-setup-wide §2b, three widths); P2 the precedence warning is shown once, never as a code in Simple, with one control; P3/P9/P11 ONE classifier (`classifySection`) decides every instruction file on every surface (the person's own section is nothing to do, an earlier release's section is grey "Update available · still works", a linked AGENTS.md is one file, the need names the file that would change), every release's section in every domain rendering is a known earlier section, and an update's guard refuses `outside_changed` unless the only extra text is the kept words the preview listed; P4 the curator repository's own CLAUDE.md and AGENTS.md carry the short section; P5/P8a/P12 ONE rule (`notOnProject`): an agent harness that never saved a project, here or on another computer, is "Not on this project" (off, not counted, no notices) until its first save, or until the orchestrator assigns it; a harness that saved only on another computer reads as a quiet "Not here yet"; P7 the terminal is named "Claude Code (terminal)" apart from the Claude app's Code tab, and an unused one is no row; P10 (owner rule: never the same information twice) the harness table's rows carry no chevron, and the press gate now fails a visible › that is not a press (`dead-chevron`); P13 a save's normalisation note never shows in Simple; P14 one save-crediting rule for a harness row, its other-computer column and the column's "as of"; P15 the Claude app's own skills are judged by content from its local copy of your Claude account's skills, with the one-line re-upload hint (Customize › Skills). (6) **Skills and docs**: both SKILL.md stamped 4.18.0 (orchestration section, `save_spec` row) and `known-skills.json` regenerated; user guide (the Orchestrate chapter, the fast lane, Remove, P15 words), `sync.md`, `api-reference.md`, `multi-harness-architecture.md` (status Shipped), glossary, decisions-app and decisions-knowledge, README, llm-docs within budget. **Proven.** New suites include test-orchestration-lane (20, 7 red when the lane seam is mutated to local-only), test-lane and test-lane-multi (real git against bare repositories, run one child computer at a time), test-lane-safety 76, test-lane-switch 21, test-setup-remove 93 (6 mutations red), test-not-on-project 29 (2 mutations red), test-instructions-p11 29 (2 mutations red), test-orchestration-store, test-context-orchestration 29, test-p14 20, test-p15 54, test-needs-agree-backup 19 (now clock-free), and test-travel-view now guards the no-tooltip rule; e2e-setup-wide §2b/§2c and the dead-chevron check in e2e-setup-world. **Audit chain.** Fable 5.2 independent review of v4180 @8d6b5645 (REVIEW-v4180-FABLE.md): SHIP AFTER FIXES, no blocker, no loss, splice or leak found in the lane; five majors fixed in 9bb8b922: M1 (a frozen lane branch was served as the newest handoff: the reader rule above), M2 (Change who plans orphaned the Spec), M3 (a Spec alone turned orchestration on, so Undo of Orchestrate undid nothing: on only by the owner's record), M4 (a stopped lane read as a green check in Simple), M5 (an identity conflict with one writer could not be cleared: the previewed restart), and minors m1, m3, m4, m7. **KNOWN AND UNFIXED.** (a) The lane has not been run on real GitHub (rulesets, fine-grained tokens, latency), on Windows (MinGit) or on Linux; git older than 2.29 is covered only by a version stub. (b) The Claude app's local copy of its skills is read only where found: its location is verified on macOS and unverified on Windows. (c) Remove was proven with fakes for the real `claude` and `agy` binaries; Windows was not run. (d) m2: the orchestrator is whoever passes its scope on that computer (another computer cannot). (e) m5: the vendor Remove proves only that The Curator's entry is gone, not that the other entries are deep-equal. (f) m6: a v4.17.1 computer reads a Spec save as that scope's newest handoff and drops `tasks` on its own saves: update EVERY computer before using orchestration. (g) m8: the Backup gate is per process, so the MCP's send after a save can run during the app's Backup (no shared ref, index or work tree is involved). (h) m9: small items (an older save of a lane-only pair opens save-not-found; a deletion record from a computer whose clock runs ahead hides the writer's newer saves until its clock passes it; a cache-clear failure is swallowed; the lane header names the key `fastLane` where the code uses `laneOn`). (i) The audit's m4 on retired computers' branches is not done, and the JSON Remove value-checks but re-serialises a file that is not in the canonical layout (Undo restores the exact bytes). (j) The check-in cost (Q7) was measured on a fixture only; presence comes from save times. (k) Orchestration reaches a second computer only after Backup brings `project.json`, and a project created on another computer appears only after Backup (roles travel by Backup, Q4). (l) The Claude app extension is still built but OFF; the tier-2 controls are still page doors (carried from v4.17.x). **Owner must re-upload EVERY changed `llm-docs/` file to Lumina (curator-agent-memory, curator-overview, curator-user-guide) and both skills' SKILL.md to the Claude app (my-curator and curator-continuity, stamped 4.18.0; examples.md unchanged), and update The Curator on EVERY computer before turning orchestration on.** **VERIFICATION:** Final gate run on 967c56cd, each heavy run alone: REAL_STATES_STRICT=1 test-real-states-readings 66/0 and test-real-states-vendor-cli 15/0; e2e-real-computer 40/0 (fewer Home needs since P5/P12; page load 59 git children); e2e-setup-left 52/0, e2e-setup 101/0, e2e-home 41/0, e2e-projects 130/0, e2e-setup-wide 104/0, e2e-computers-agree 232/0; e2e-setup-world all 10 shards 0 failed (with the new dead-chevron check). npm test on the final merge 04f85342: 546/548 — test-changelog-completeness (the version order release.js's bump closes) and test-real-states-readings' control (~/.claude.json's mtime moved: Claude Code rewrites that file itself; the suite is 66/0 alone and the other five watched files were untouched); the a-1440-pages shard (Team's brain) 0 failed on 04f85342. Rehearsal: v4.18.0-wintest.1 on f8fc196c: Linux offline 547/548 (the one red: the changelog version order release.js's bump closes); Windows installer tests, Windows one-line install, desktop build gate, Windows installer build and in-app update rehearsal green. |

- **Version:** 4.17.1
