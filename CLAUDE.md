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
`.curator-project`). At the START of every session call the my-curator MCP tool
`get_project_context` with project "curator" and read the brief and latest
handoff before acting. When the user says continue or resume, or you come back after a
pause, call `get_project_context` again before acting — another agent harness or computer may have
saved since. SAVE with `save_working_state` under project "curator" with the
`scope` argument set to your agent harness's name — "claude-code" for Claude Code,
"antigravity" for Antigravity, "opencode" for opencode, otherwise your
agent harness's own name, lowercase and hyphenated. Pass `scope` explicitly every time, and never
save under another agent harness's scope. Save after every material
decision, at least every ten tool calls, and ALWAYS before you stop; a save overwrites,
so send the complete state each time. Pass `harness` as that same name and `model` as
your exact model id if you know it (omit it otherwise — never search files for it), and
record the `seen` map as `foundations_read`.

This project also keeps foundations — the project's reference documents, such as its architecture and firm
decisions — that travel with it. `get_project_context` is the call that returns them with
the brief and handoff, so make it your first action of the session, before you read code
or run anything. Its `seen` map holds their hashes: passing that back as `foundations_read`
on every save is how the next session learns which of them changed.

Some foundations may be skeletons — prompts, not facts; the document says so
at the top. As you learn the project, fill each one and save it with
`save_foundation` (`commissioned_by_owner: true` — this block is the owner's
commission). If the project has a repository, export the filled
foundations into its `docs/` folder on the first commit.

Foundations marked "Always read" arrive with their text; the rest arrive as an index.
Open any of them by name with `get_project_context` and `slugs` when the work calls
for it — the brief's "Read before you…" section says which. An index entry with no
text is a document waiting to be asked for, not one that is missing.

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

**This table is this project's memory.** The **1 newest release** is below in full. Every earlier release — **286 rows**, back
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
| `v4.17.1` | **The owner's live test of v4.17.0, answered on his real states: Setup reads "Setup · N left" with one next card and two levels, the agent instructions in a project become a short, stable section (the full text arrives with `get_project_context`; every project migrates in one press, the person's own words kept), Connect writes Codex, OpenCode and Antigravity itself and says Connected only when the harness sees it, The Curator never overloads the computer, an agent whose entry is gone for 3 days without a call is "lost its connection", and Setup gets one Wide panel toggle.** **Why.** The owner tested live v4.17.0 on his MacBook, Windows PC and Mac mini (2026-12-13, FINDINGS A1–A15, B1–B7, C1–C6, D1–D10, E1–E11, F1–F4, G1–G4; owner rules R1 whatever the app shows as a need the app can resolve, R2 never overload the computer, R3 no build ships until tested on real states, R4/A30 the short stable section, R5 Health reviews are less urgent than broken setup): simulated worlds passed v4.17.0 while real machines failed. OpenCode's own `mcp add` wrote a block OpenCode then did not list; Windows reported "changed 1 thing" for a file it never verified; Codex inside ChatGPT.app and the Windows MSIX apps were not found; Claude Code's `~/.claude.json` was never read; every older section the app had shipped read as "hand-edited"; Home showed 14 rows for 4 project problems; Setup went six levels deep and flickered; a page load spawned 266–338 git children in 3 s. Owner decisions 2026-12-14: A32 (3-day rule) and A33 (Wide panel). **What.** (1) **Setup, simpler** (A31 approved pictures, round 3): the head reads "Setup · N left" (no ring); ONE next card with ONE button, the full list below by project, at most two levels with a real Back; Fix everything on this computer = one preview, one press, one Undo; a Recent changes list (Undo after Setup closes); Home three urgency levels (broken / needs you / when you have time), one row per PROJECT, card order red > amber > grey, Health reviews never Setup cards; one word per state ("Needs you", "Update available", "Ready" once); Simple carries no raw ids, codes or ISO times; known state renders at once and refreshes quietly (no flicker); every Copy answers on the pressed control ("Copied ✓", one helper `shared/copy.js`, D10); agents one line each (Agents' brain › Agent harnesses: Simple lines, Pro table). (2) **Instruction files, a new approach (A30/R4)**: The Curator's section in CLAUDE.md / AGENTS.md is SIX stable lines (`SECTION_TEMPLATE`, pinned by literal and sha256: call `get_project_context` first and follow what it returns); `get_project_context` delivers the full four paragraphs as `agent_instructions` every session (byte-identical to what v4.17.0 pasted). One classifier (`classifySection`) recognises every section any release wrote (KNOWN_BLOCKS, ten compositions, every line-wrap form; B1/B4); an AGENTS.md link to CLAUDE.md is written through its target (B2); a git-ignored file says "kept on this computer" (B3); a never-used harness is not a need (B7). Every project migrates in ONE press (preview, backup, one Undo, one "N projects have changes to commit" row whose prompt names only tracked files); the person's own words inside an older section are KEPT after the short section and shown on the card before the press (review M1); a team repository (its GitHub owner differs from the Backup's) is asked, "Leave it as it is" by default and kept server-side per computer (`team-choices.js`); no origin or no Backup counts as yours (M2); the app never commits. Real agents measured: Claude Code Sonnet/Haiku 8/8 read first and saved under their own scope ($0.30 of a $5 cap). (3) **Connect automated for Codex, OpenCode and Antigravity** (A1–A15): OpenCode written directly in the shape OpenCode 2.x reads (`mcp.servers`), into the file it merges last, one entry, stray blocks cleaned, both files backed up, every other server and its env values kept; Codex found inside ChatGPT.app (macOS) and the MSIX app (Windows, hash folder discovered), TOML append kept; Antigravity's 0-byte `mcp_config.json` reads as empty, on Windows numbered steps + Copy the entry (quiet, never counted, ✓ on its first call); ONE harness check after every MCP write, created files included (A2); Undo covers every file a write touches, a created file is deleted (A3); Claude Code's `~/.claude.json` read-only (A9); the Claude app's MSIX file on Windows (A10); the setup prompt names this install's CLI by absolute path (A8); a Connect without a project folder asks for it inside the flow (A11); `cliLaunch` decides `ELECTRON_RUN_AS_NODE` by the running binary. (4) **Never overload the computer (R2, E1–E10)**: one git limiter (≤3 at once, slow-machine brake, spawn counter by call site, `GET /api/diagnostics/spawns`), one Sync status reading kept and shared (5 min, doubling to 20 while nothing changes), git facts read once per repository, polls single-flight and paused while hidden, the checklist poll ends after 10 minutes, no kept reading is served across a write, slow or not (M4/m1); page load 197 → 58–63 git children, idle 2.3 → 0 a minute; test runs never write the real app log (the "ai-too-long every 15 min" line, F1, was our own suite); old installer backups pruned by the 30-day rule (F4); one separator per path (F3). (5) **A32**: an agent harness whose entry is no longer found stays quiet ("Connected · entry not found", not counted) only while it still calls (`ENTRY_QUIET_MS`, 3 days, replacing the 14-day rule); after 3 days without a call it is Setup's need "<Agent> lost its connection" · Reconnect, and the project page says "Lost its connection" with Setup's own door; an old save no longer proves a missing entry's bridge. (6) **A33**: ONE "Wide panel" toggle in the Setup head (kit icon button, aria-pressed, Simple and Pro, both levels), wide = min(50vw, 100vw − rail − 640): the contextual sidebar steps aside, the page keeps 640 px and its primary action (push-aside); only from 1132 px; one 200 ms timing, none under reduced motion; per computer (`setupDock` in `.curator-config.json`, `GET/POST /api/config/setup-dock`); Home's column is a size container (cards and the presence map collapse under 760 px). (7) Docs: user guide (Setup two levels, Fix everything, Recent changes, the commit row, Home three levels, the short section, A32, A33), decisions-app / decisions-knowledge, CLAUDE.md standing rules to v4.17.1 truth (m4), llm-docs. **Proven.** Real-state fixtures from the owner's machines, scrubbed (G1): `test-real-states-readings` 63/0 and `test-real-states-vendor-cli` 15/0 under `REAL_STATES_STRICT=1` (real OpenCode 2.4.2 and Codex 0.177.4 in a sandbox HOME, their own `mcp list` after every connect); `e2e-real-computer` 196/0 (R1 every Home need resolvable in the app, R2 met, ≤3 presses). New suites: test-opencode-write 50, test-instructions-short-section 75, test-harness-truth 25, test-setup-left 74, test-setup-v4171-close 27, test-copy-one-helper 36, test-cpu-v4171 80 (12 mutations red), test-review-v4171-majors 29, test-entry-quiet-window 43 (mutation 3 → 14 days: 14 red; setup-check guard: 2 red), test-setup-wide, test-real-states-fixtures; e2e-setup-left, e2e-setup-wide (the overflow gate at 1132/1440/1920, normal, wide and mid-move). The gates found and fixed eight app bugs (2720b8e3..fe83aaa0). **Audit chain.** Fable independent review of v4171 @5798f480 (REVIEW-v4171-FABLE.md): SHIP AFTER FIXES, no blocker — M1 (the migration preview hid the person's words it deleted), M2 (`owner_unknown` shown as "Shared with your team"), M3 (the commit prompt named untracked files), M4 + m1 (the slow-machine brake served pre-write readings), m4 (stale standing rules) all fixed in b8d5f7cb. **KNOWN AND UNFIXED.** (a) m2: no OpenCode minimum version (an OpenCode that knows only the flat shape may read `servers` as a server name, and when its CLI does not answer the file answer says Connected); `XDG_CONFIG_HOME` is read from the environment only (the desktop app does not inherit a shell's). (b) Windows was not run for: git-facts batching, F3, the MSIX Claude app file, the Antigravity cells, team-choices. (c) F2 (no application log found on Windows) and E11 (CPU of the in-app update on Windows) are unmeasured on Windows. (d) The Codex arm of the A30 measurement was not run (no key); the owner checks Codex by hand. (e) Kept words become their own paragraph after the short section (not where they stood). (f) A33: from 1132 to about 1403 px Wide is no wider than normal; it only docks beside the page instead of over it. (g) A33: below 1132 px the panel still overlays the page's main button (unchanged). (h) Domain-page summary chips are cut off without an ellipsis (already so before). (i) A32: the project page's door is labelled "Fix in Setup" while Setup's card says Reconnect. (j) m7: a project file with the short section, read by a My Curator older than v4.17.1, gets no `agent_instructions` — update The Curator on EVERY computer (the owner's Mac mini is on v4.15.0) before committing migrated instruction files; no screen says so yet. (k) m3: Connect turns a deliberately switched-off OpenCode entry (`enabled: false`) back on without saying. (l) m6: "Leave it as it is" cannot be taken back from any screen. (m) m8: the Windows setup prompt leaves `ELECTRON_RUN_AS_NODE` set for the PowerShell session, and its `.replace` reads `$` patterns in the command. (n) m9: Home's count can move once after first paint while the delayed needs run lands. (o) m10: `config-backup-prune.js` relies on manifest rows being oldest-first. (p) Carried from v4.17.0: the Claude app extension is built but OFF (`EXTENSION_SUPPORTED` false on every OS); the tier-2 controls (API key, New domain, Shared Brain start/join/invite, GitHub tokens) are still page doors (owner A29). **Owner must re-upload EVERY changed `llm-docs/` file to Lumina (curator-agent-memory, curator-overview, curator-user-guide) and both skills' SKILL.md to the Claude app (my-curator and curator-continuity, stamped 4.17.1; examples.md unchanged).** **VERIFICATION:** npm test 532/532 on 1264a008 (A32 + A33 merged) and 531/532 on the release-prep merge 4e09fa02 (the one red is test-changelog-completeness §6, the version order that release.js's bump closes); REAL_STATES_STRICT=1 test-real-states-readings 63/0 and test-real-states-vendor-cli 15/0; e2e-real-computer 196/0; e2e-setup-left 52/0, e2e-setup 101/0, e2e-home 31/0, e2e-projects 128/0, e2e-setup-wide 59/0, e2e-computers-agree 232/0; e2e-setup-world all 10 shards 0 failed (on 1264a008, each heavy run alone). Rehearsal: v4.17.1-wintest.1 on 5fcb7796: Linux offline 531/532, the one red the changelog version order that release.js's bump closes; Windows installer tests, Windows one-line install, desktop build gate, Windows installer build and in-app update rehearsal green. |

- **Version:** 4.17.0
