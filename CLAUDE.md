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
- No React/Vue, no build step. The rail is Home · Your brain · Team's brain · Agents' brain, then Backup · Pro · Settings (2026-12; names ONLY from `shared/brains.js`; view ids `home`, `domains`, `shared`, `memory`, `sync` unchanged; Chat · Domains · Projects until then). Chat is the hosted view **Ask** (a brain's header button) and Ingest the domain page's **Add** tab (always in the column, hidden when not selected, never remounted by a tab switch or a Pro toggle); a domain's Shared Brains are Team's brain's pages (`goToTeamBrain`), no longer a panel on the domain page.
- The six design rules bind every view: one overview card (`renderOverview`), one heading rule, the step-body rule, the monitor (`renderMonitor`), continuity by identity (`identitySlotClass(slot)` / `domainIdentityClass(map, slug)` — the domain's RECORDED slot, never its list position; `identityDotClass(index)` is palette arithmetic only and no view may call it), the depth bar (`renderDepthCell`). One sidebar component everywhere. **Plus the shared kit (v4.3.0, owner D1–D10):** a new or rebuilt view draws rows, statuses, notices, pickers, tables, folds, the page header and every figure ONLY from the seven parts — `shared/format.js` (ONE formatter, sizes ÷ 1024), `status.js` (closed vocabulary, D9 tones), `notice.js`, `row.js`, `tabs.js`, `table.js`, the `cur-fold` fold — plus `object-page.js` and `verbs.js`; Projects (v4.3.0) and the Domain page (v4.4.0, `views/domain/{model,page}.js`) are built on them (`test-kit-parts.js`, `test-format.js`, `test-projects-page.js`, `test-domain-page.js`).
- A warning, a cost or an outcome never sits behind a chevron (v3.16.1).
- JSON mode for ingest, text mode for chat. UI auto-refreshes after every mutation.
- Setup is ONE right-side panel ("Setup · N of M ready"), never blocking and dismissible. It opens on first launch for NEW users only; it reopens from the rail's Setup entry, Home's Setup chip and Settings › Show Setup; it counts only required, built sections, so a first run reads "0 of 3". It replaces the two-door first-run panel (2026-12-11, owner-approved), and it writes nothing when it opens. [decisions-app.md#product-shape-and-ui](docs/dev/decisions-app.md#product-shape-and-ui) Its first-run trigger reads config keys only, never `.env`.
- No `--text-dim` token; use `--text-2`. Undefined `var(--x)` fails silently — `test-css-tokens.js` guards it.
- Settings › Agents in Pro ("MCP bridge" until v4.6.0) is the section kit (overview + four head·card sections) held to `scripts/test-next-page-contract.js`; no page-private class. Settings itself is one object page with five tabs and no sidebar (v4.6.0, `noSidebar: true` → the shell's `data-no-sidebar`).
- The boot guard lives in `index.html`, not `app.js`.
- ONE Pro switch (`uiDetail`, `/api/config/ui-detail`, `shared/pro.js`; rail above Settings + Settings › General; everyone starts simple; this computer only): TWO LAYOUTS, ONE DATA MODEL (owner D1, 2026-11-27; supersedes v4.2.0's "Pro only REVEALS", which superseded "no persona or mode switch") — Simple composes answers, Pro shows full tables, open, and may add tabs/columns; the invariants hold: a warning, cost, refusal, confirm or outcome is NEVER Pro-only (not in a hidden element, not in a Pro-only tab or column), every task finishes in Simple, one name per thing, no behaviour difference, a non-default Pro setting is said in Simple (`test-pro-guard.js`, `pageParityFaults` per tab — on the Domain page over the REAL `renderMain` in both modes, `test-domain-behaviour.js`; an outcome a page draws itself carries `data-never-pro`). No per-block PRO labels (D5).
- **"Agent harness" everywhere, Simple and Pro** (owner P6-D0, 2026-12-01; replaces D4 of 2026-11-27, "Agent" in Simple headings and "harness" in Pro): the app an AI agent runs in, glossed on first use with the ⓘ; "tools" means only the 24 MCP tools; read-first words on screen are Always read / When needed / Hidden; on-disk and API names unchanged. Controls that open or do something show `cursor: pointer` and every listbox a visible hover (`test-next-views-kit.js` §5).

### App lifecycle → [decisions-app.md#app-lifecycle-install-and-update](docs/dev/decisions-app.md#app-lifecycle-install-and-update)
- No Stop button and no `/api/shutdown`; the server runs until quit. Restart uses `process.execPath`.
- Auto-update = `git fetch` + `git reset --hard origin/main` + `npm install` + `build-app.sh`; `main` auto-updates real machines.
- Absolute node path embedded in the AppleScript; `install.sh` auto-provisions Node and git.
- Plain semver, no pre-release suffixes.
- GitHub's release list is read only by `fetchReleaseList()` (route and desktop resolver): 8 s for the answer, then 15 s for the body; a body that does not arrive in full is a network failure ("try again"), `unexpected-response` only for a parsed wrong shape; `per_page=10` (v4.2.2).
- Windows app (v4.0.0): an NSIS per-user `.exe`; on win32 the bundle marker `.curator-bundle` is the ONLY bundle signal and the packaged app without it refuses to start; data in `%LOCALAPPDATA%\TheCurator\App`; bundled MinGit (every copyleft component's source on the release); updates by a verified silent installer, never electron-updater.

### Models, keys and money → [decisions-app.md#models-keys-and-money](docs/dev/decisions-app.md#models-keys-and-money)
- API keys are UI-first: `.curator-config.json` beats `.env`.
- One LLM chokepoint, `generateText()`; the build model is chosen explicitly (last-saved-wins retired, `ACTIVE_PROVIDER_DERIVED`); fallback chains escalate FORWARD in time and every rung is priced.
- `getProviderInfo` falls through to whichever provider has a key — never infer the provider from a label; assert the resolved one.
- A TIERED price (`claude-haiku-5-5`) is charged per call by `priceUsageUsd` and estimated by `estimateCallRates` — never read a flat `getModelPrice` into a cost; Anthropic offers the current generation + the one before, and a retired pick moves FORWARD (`RETIRED_MODELS`).

### Security, credentials and paths → [decisions-app.md#security-credentials-and-user-data-paths](docs/dev/decisions-app.md#security-credentials-and-user-data-paths)
- The server binds 127.0.0.1 only, with a cross-origin guard on mutating requests and a Host-header guard on all.
- Credential files are written 0600 and atomically; any new secret file joins the startup sweep.
- Every user-data path resolves through `src/brain/paths.js`; bundle detection is POSITIVE and fail-safe (unrecognised ⇒ repo mode).
- Check entry (`POST /api/mcp/install/check-entry`) runs a command from ANOTHER app's file, so only this app's launcher, or a `node` whose REALPATH is the node this app runs on (`process.execPath`, never a file merely named `node`) + THIS install's `mcp/server.js` [+ `--domains-path <abs>`], ever runs (`vetEntry`); never the entry's `env`; body `{id}` only, the install gate. The retired `write-config` / `claude-full-config` routes are gone (v4.1.2).
- Git runs ARGV-ONLY: `git()` in `sync.js` is `execFile` with an argument array and refuses a string, so no folder name, URL or token is ever read by a shell (v4.1.2).
- A settings file (`.curator-config.json`, `.sharedbrain-config.json`) that exists but cannot be read is NEVER overwritten: a 0600 copy `<file>.unreadable-<sha12>` is kept, every write is refused `config_unreadable` (409), and only the user's Start fresh sets it aside (v4.1.2).
- The Setup installer is the ONLY writer of another application's files (owner-approved 2026-12-11). It writes on the person's press, after a preview, and only: the `my-curator` MCP entry in a harness's own settings at a location verified for that OS; the two skill folders; and The Curator's own section of a repository's `CLAUDE.md` / `AGENTS.md`, plus `.curator-project`. Every write backs up first (in the app's user-data folder), is compare-and-swap, is undoable for 30 days, and touches nothing outside its own key, folder or section. It never writes a hook (`my-curator install-hooks` stays the way), never commits, and never writes outside a folder the person chose. [decisions-app.md#security-credentials-and-user-data-paths](docs/dev/decisions-app.md#security-credentials-and-user-data-paths)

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
- Every write path (ingest, compile, `compile_to_wiki`) calls `ensurePagesInIndex`: EVERY page it touched that `index.md` lacks gets a row (not only created pages), re-read at merge time. Only Health's user-triggered, previewed, deterministic **Rebuild index** (`indexDrift`: not auto-fixable, not dismissible, skipped on mirrors) repairs the rest.
- AI Health is READ-ONLY; the semantic-duplicate scan is opt-in, cost-gated and capped; a merge that DELETES requires a preview first.
- Every Health write copies each file it changes first (`health-undo.js`, at `writeFileAtomic`'s recorder and the wiki `rm`; a copy that fails stops the write), outside `domains/`, never synced; Wiki health › Recent changes undoes a change all-or-nothing for 30 days on THIS computer and refuses if any file changed since (owner, 2026-11-07, reversing "no in-app revert"). No undo over the MCP.
- Find duplicate pages remembers answers per domain outside `domains/` (`duplicate-checks.js`), bound to pages, model, prompt and openings; batch merge is server-checked: a remembered high-confidence answer AND `isSpellingVariant`; `isMergeableSlug` is the one test for candidates and merge.
- Every merge that deletes a page composes through `page-merge.js`: the kept page is the base, the rest moves verbatim under `## Merged from <slug>`, and `findLostLines` refuses a delete that would lose a line.
- Wiki health keeps its nodes across a paint (`shared/morph.js`) and follows the press rule: the pressed control answers, a question and an outcome appear on the row, nothing above moves, focus never lands on `body`; `scripts/e2e-wiki-health.mjs` holds the thresholds. Free repairs that delete nothing run on press.
- Wiki health is ONE list on the domain's Health tab (Your brain, 2026-12-02; the three lanes retired): the ring counts PAGES from the same scan (`health-model.js healthTally`; a page that cannot be placed never counts as fine), one row shape with ONE button, details in the drawer; quiet counts filter the candidate memo after a merge rather than re-run the pass.
- The review desk shows both pages by default; a merge's gate needs the comparison visible 500 ms and a matching server `basis`. Compare all is one resumable job across domains that recovers PAUSED and stops at 120% of its confirmed spend.
- A family on the desk is a walk: the page that stays, then one decision per page through the same gate; A~B and B~C never prove A~C, and the screen says when the AI never compared two pages.
- Every deleting Health route verifies its claim on disk; frontmatter is preserved byte-for-byte; repairs never edit code fences, `.trash` or `.obsidian`; Sync never pushes credential-shaped files; every server a test starts sets `CURATOR_NO_OPEN`.
- Health dismissals are persistent, synced, and offered only on review-only rows. Domains are siloed by default.
- A summary lists entities under "Entities Mentioned" and concepts under "Concepts Introduced or Referenced" — the page's FOLDER decides, `injectSummaryBacklinks` and the `missingBacklinks` scan read BOTH, and `writePage` dedups again AFTER its link rewrites. Health's `summaryLinkSections` is a safe, deterministic, free fix behind a hard guard (`summaryTidyGuard`: never writes unless the link-target set and every line outside the two sections are unchanged); Health's link rewriters go through `dedupRewrittenBullets`.

### Ingest → [decisions-knowledge.md#ingest](docs/dev/decisions-knowledge.md#ingest)
- The batch prompt's stable prefix must be byte-identical across batches, or caching silently costs more.
- An ingest checks it can write BEFORE its first paid call (`assertIngestCanWrite`; a missing `log.md`/`index.md`/page folder is created, not refused) and never throws a paid result away after it; text sources are decoded by `decodeTextBuffer` (valid UTF-8 byte-identical, 1252 by table — never Node's `TextDecoder('windows-1252')`), `raw/` keeps the original bytes.
- An ingest fold redirects only a spelling variant (`isSpellingVariant`) and goes through the same no-lost-line guarantee; Jaccard folding is retired.
- Exact-name reuse never overwrites: old text stays and new wording is added only when mostly new (threshold 0.5, notice on drop); a source with the same sha256 already completed leaves existing pages byte-identical.
- The `index.md` embedded in the outline and single-pass prompts is capped at `INDEX_PROMPT_BUDGET_CHARS` (150,000) by `indexForPrompt`, INSIDE the builders; under the cap the prompt is byte-identical, over it the rows most related to the source are kept, and it logs to stderr only (nothing the model produced is dropped). A complete index without this cap overflows Haiku 4.5's window.
- If the pipeline drops, redirects or renames anything the model produced, a user-visible warning says so; repeated warnings aggregate at one chokepoint (except near-duplicates and trunk pages).
- `parseJSON` is lenient — validate its output, never truth-test it; fix a shape bug on every path that consumes it, the first-running one first.
- A broken-link rate from one run is noise, not a gate.
- Phase-2 batch replies are filtered to the pages that batch was asked for (`filterBatchReply`; set-aside copies are a reserve, never a warning); a summary lacking title, source or takeaways warns (`summaryShapeWarning`); a different source with the same summary slug gets a hash-suffixed slug (`resolveSummaryPath`).
- The batch queue lives outside `domains/`, runs strictly sequentially, decides duplicates at create time, and recovers PAUSED — nothing auto-starts spend.
- A hard-data source that names existing pages or shares a distinctive identifier with them is shown a bounded excerpt of their current facts (`existing-facts.js`, ≤ 4,000 chars, in the batch PREFIX) and adds only new or changed facts with their version; prose, empty domains and re-readings stay byte-identical.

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
- The knowledge folder cannot change while Sync is connected (the folder routes refuse `sync-connected`); `push()`/`pull()` refuse `folder-changed` when the folder is not the one recorded in the sync repo's `curator.workTree` (stored and compared exactly; the routes accept that one folder while connected, the way back). A Pull counts only a path PROVEN absent as a create (`localPathState`). A failed connect leaves the install as it found it (v4.1.2).
- Sync asks before it deletes: a push or pull that would delete more than 5 files, a whole domain, or ≥3 files over 10% of the tracked ones is refused with a confirm token bound to that exact set (`sync-deletions.js`); the pull merges the exact commit it assessed; the folder's real path is recorded as `curator.workTreeReal`.
- Record files (`.raw-manifest.jsonl`, `.health-dismissed.jsonl`, `log.md`, state journals) are re-merged after git's merge as a three-way set of records (`sync-records.js`, `reconcileRecordFiles`), never `-X theirs` and never `merge=union`; wiki pages and `index.md` are never listed.

### The MCP → [decisions-agents.md#my-curator-mcp](docs/dev/decisions-agents.md#my-curator-mcp)
- The MCP is a full read+write client of the SAME brain functions; count tools from `mcp/tools/index.js`, never from prose.
- Every mutating tool calls `refuseIfReadonly()`; the tools that write WIKI pages also call `invalidateGraph()`. The working-state writers (`save_working_state`, `save_project_brief`, `save_foundation`) call `refuseIfReadonly()` but deliberately NOT `invalidateGraph()`, because state never goes through the wiki graph. Derive each list from the call sites.
- Any `src/brain/` module reachable from `mcp/` must never write to stdout (diagnostics go to stderr).
- `get_index` is paged (≤ 60 KB per reply; views `index` and `pages`, `type`, `slugs`); a small index with no arguments stays byte-identical markdown. `indexDrift` is app-only over MCP.
- Responses are budgeted in tokens (400 KB cap, progressive trim); path traversal is refused at `resolveInsideBase()` and at the tool arguments.
- The usage log is content-free, outside `domains/`, and nothing branches on `clientInfo`.
- The agent-instructions block is four separately pinned paragraphs; the first is frozen (sha-pinned).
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

**This table is this project's memory.** The **3 newest releases** are below in full. Every earlier release — **281 rows**, back
to `v2.4.2` — is preserved
**byte-for-byte** in **[CHANGELOG-ARCHIVE.md](CHANGELOG-ARCHIVE.md)**, and indexed one line each in
**[docs/dev/release-index.md](docs/dev/release-index.md)**. Nothing has been deleted or
shortened; the older rows have only moved out of the auto-loaded file.

**The row cap is 3** (`const CAP` in `scripts/test-changelog-completeness.js`; lowered from 6 on 2026-09-23 because six rows alone measured 39 KB). A release adds its own row; when the table is AT the cap, the release first moves the OLDEST row to the top of CHANGELOG-ARCHIVE.md's table byte-for-byte, adds that row's one-line index entry at the top of `docs/dev/release-index.md`, and updates the three counts (here and in the archive's header). `npm test` and `release.js` both refuse a fourth row.

**Read the newest rows first** — they carry the measurements and the *KNOWN AND
UNFIXED* items most likely to still be live. Then, before you change anything
with a history (a guard, a prompt, a fallback chain, a money or write path),
find it in the index and **open its full row in the archive**. An index line is
a pointer, never the record: a row that reads like noise is very often the only
surviving explanation of why something is the way it is.

| Commit | What it fixed |
|---|---|
| `v4.16.1` | **The owner's check of live v4.16.0: Setup's Agents' brain section reports on the project you are looking at, the project-folder row follows the in-use rule and says what the folder is for, the Setup ring is still, and the red "did not survive the save" banner appears only for a real loss.** **Why.** On live v4.16.0 the owner saw every project's Setup section say "Write the brief · No brief" and "Choose the project's folder (repo_not_set)" while the projects had briefs; a ring that spun all the time; and a red "Part of the last handoff did not survive the save" on curator after a complete save. **What.** (1) Setup reported on the FIRST project found (posts), never the viewed one: the panel now sends the project being looked at (`viewedProject()` + a `curator:viewed-project` event, `overviewQuery()`), and the server's pure `pickSetupProject()` otherwise takes the most recently active project; the section names it ("Project curator"). (2) The folder row follows the v4.14.2 rule using the SAME evidence as Home and the project page (`attachInUse`, harness-credited sessions and saves): To do only for a project in use on this computer, Set up later otherwise, no row for a domain's own project; one line in Simple says what the folder is for; no raw code token in Simple (a guard over the rendered panel and every refusal sentence). (3) The section header follows its rows (a project in use without a folder is To do and not counted ready; head, rail ring and Home chip agree). (4) The Setup head used the running-work ring with an orbiting dot: now a still ring (`progressRingHtml({still:true})`), no animation at rest, reduced motion respected. (5) The banner: the curator save was complete but one malformed foundations-read entry was dropped, which the store (safely) classes as trimmed, and the banner quoted the harmless first note. New `saveLoss()`: red only for a loss in the handoff body or an unrecognised field, quoting the note that reports it; a foundations-read-only trim is an info notice "The last handoff was saved in full" (with the right count, and any shortened-summary note kept); a noted save shows only a quiet Pro line. **Proven.** Mutations, each restored by `cp` with a sha256 check: 15 unit + 4 e2e (fix round), 3 (section state), 7 (review round, incl. the real in-use window executed unseamed). New suite `test-setup-overview-project` (71 checks). **Audit chain.** Short Fable review of main..382454b7: SHIP (no blocker/major; confirmed by probe that `saveLoss` never hides a real body loss); its minors 1–5 fixed (Setup's in-use evidence wider than Home's — now one function; the real in-use path untested; budget-omission count; journal wording; a lost shortened-summary note). **KNOWN AND UNFIXED.** Review LOW 6–8: the Pro-only noted line also carries the `computer identity:` warning (shown nowhere before); usage keyed by project name across domains; a viewed project beyond the listing cap falls back to the most recent; two test pins partly self-referential. A template brief written by New project counts as a written brief. The store still classes a dropped foundations-read entry as trimmed (only the UI wording changed). llm-docs unchanged, so no Lumina re-upload from this release. **VERIFICATION:** npm test 492/492 on 382454b7 and again on c63be33d (with the review fixes); e2e on 382454b7: setup 101/0, projects 165/0, home 28/0, settings 87/0, world-v412 104/0, what-they-read 37/0, navigation 60/0, sync 90/0; on c63be33d: setup 101/0, projects 165/0, home 28/0, world-v412 104/0. Rehearsal v4.16.1-wintest.1: Linux red only on the changelog version order; Windows installer tests, one-line install, installer build and in-app update rehearsal green. |
| `v4.16.0` | **Setup: one right-side panel that says what is ready and connects any agent harness with one press, on every OS; a redesigned rail with Setup always one press away; the agent instructions in the glossary's words and safe for Antigravity.** **Why.** The owner's onboarding decisions of 2026-12-10/11 (contract handoffs/2026-12-10-orchestration/setup/CONTRACT-SETUP.md, O1–O15 approved, §C rail entry, §D rail C2-final): multi-harness work needs MCP entries, skills and instruction files per harness and per computer, and only Claude was automated. And the owner's 14-day bisection: Google Antigravity's backend refuses every request (HTTP 429 RESOURCE_EXHAUSTED, "models unavailable") when AGENTS.md / GEMINI.md contain an identity clause naming Claude Code (the block mapped each harness that way). **What.** (1) **Setup** replaces the first-run panel: one right-side, non-modal panel "Setup · N of M ready" (N of M counts only required, built sections; a first run reads 0 of 3), sections by need (Get started · Your brain · Connect your AI agent · Team's brain · Agents' brain · Messaging · Orchestrate "Coming next"), opens on first launch for new users only (its trigger reads config keys only, never `.env`), reopens from the rail, Home's chip and Settings › Show Setup; docks only when the page keeps ≥ 640 px, otherwise overlays. (2) **Connect your AI agent** in 3 steps (which harness and what for → what will change → a live checklist → Try it), button "Connect ‹harness›", with API-key help, first-use glosses, a skills download for the Claude app (one guided upload), honest head ("Claude app · 1 step left"), Undo. (3) **One installer, three doors** (`src/brain/setup-install/`: pure planner + executor; the panel, `my-curator setup` (preview by default, `--yes`, `--runs`, `--undo`), and a setup prompt for the judgment parts): the harness's own add command first (`claude mcp add --transport stdio --scope user <name> --env K=V -- <cmd>`, `codex mcp add`, `agy mcp add -e K=V <name> -- <cmd>`, `opencode mcp add --global --env K=V <name> -- <cmd>`, shapes from real help text / docs), the CLIs bundled with the Claude app and the OpenCode desktop app found when not on PATH; JSON merge or append-only TOML otherwise; never `~/.claude.json` by file; only VERIFIED locations (`src/brain/harness-locations.js`, per OS; Windows 7 verified by the owner's check); backup in the app's user-data `.setup-install/` (git-ignored, 0600/0700, pruned after 30 days), compare-and-swap, run row before the first write, Undo all-or-nothing for 30 days; 60+ named refusals with Simple and Pro words. Firm-decision change (owner-approved 2026-12-11, decisions-app.md): the app writes another application's files only through this installer, on press, after a preview. (4) **The rail's bottom group (C2-final)**: Setup ring with ◆ and N/M, Backup with one badge system ("99+"), the Pro tile (role=switch; "Pro view: more detail and controls. Free."), a Light/Dark pair, the Settings cog. (5) **Agent instructions** in glossary words ("brief", "agent harness", "Always read", "the project's reference documents"), and the Antigravity-safe mapping `"claude-code" for Claude Code, "antigravity" for Antigravity, "opencode" for opencode`; ONE guard (`test-no-antigravity-refusal`) over every model-read text (block, skills, MCP descriptions and replies, setup and resume prompts, context framing); an older known block is "Update ready" in CLAUDE.md but a ◆ need in AGENTS.md / GEMINI.md that says it can stop Antigravity answering; a findable answer in docs/errors.md and llm-docs; agent-read headings `## Brief` / `## Save history` (old briefs keep working; the structured writer keeps `## Standing brief`, the public spec). (6) Docs: the user guide's Setup chapter (tables per harness and OS), README line, glossary Setup terms, decisions-app/agents, llm-docs within budget. **Proven.** Every package's guards mutation-proven (restored by `cp` with sha256): S0 12, S1 11, S2 11, S3 10, S4 14, fixup1 4, fixup2 9, audit-1 fixes 20+, re-audit fixes 7, layout 5, usability 18 + 6 e2e, Windows argv/discovery 11, Antigravity guard 7, last round 11. Live re-measurement of the block (Claude Code headless, Sonnet 5.5 and Haiku 5.5): new text not worse than v4.15.0 on read, save, own scope, harness and re-read (8/8 each); the Antigravity-safe revision 3/3 Sonnet and 4/4 Haiku, a same-day Haiku control showing the first-action order is noise; total spend $2.87 of the owner's $3. Owner checks: a read-only Windows check by Claude on the owner's PC (found the two argv bugs and the bundled CLIs); Antigravity skills recognised up to date on the owner's second computer. **Audit chain.** Design review of the rail (Fable): C2 not ship-quality → C2-final. Fable data-safety audit 1: SHIP AFTER FIXES (F1 project folder not vetted — could write the domain schema CLAUDE.md; F2 vendor update remove+add could disconnect silently and drop keys; F3 backups never pruned; F4 symlinked parents; F5 token not bound to target; F6 run row after the last item; F7 partial undo; F8 Windows repo paths), all fixed. Re-audit: SHIP AFTER FIXES (N1 a repo holding the knowledge folder refused — the maintainer's own setup; N2 identity, not spelling; N3), fixed. Cold-gate usability read: 8 confusions (API key, a green head over a not-connected row, PRO read as paid, a leaked code word, harness list, glosses, tallies, step state) + 5 bugs, fixed. Orchestrator screen check: dock squeezed Home at 900–1200 px, fixed. **KNOWN AND UNFIXED.** (a) Audit lows L3 (JSON merge re-indents), L4 (temp files briefly default-permission), L8 (three-process lock race; each writer keeps compare-and-swap), L9 (a `.env`-only key shows "Add an API key"); N4 (a quit while a vendor command runs makes that run non-undoable, said honestly); F5's target is bound by the route's token, not inside `applySetup`. (b) Windows: Antigravity and Cursor cells unverified (not installed on the owner's PC; Cursor's docs redirect off-domain); the app's Windows press for a project folder and the Claude app Connect/Undo are to be tried by the owner on the release. (c) Settings › Agents' legacy installer keeps its own plan/apply (shares the lock); re-point later. (d) Not built: "Not now · back in 3 days" on optional sections, invite pre-fill (Join a team shows the invite's words), messaging preference not read by the server; Orchestrate is "Coming next". (e) e2e-navigation G3 (median timing) fails on this machine as on main. **Owner must re-upload EVERY `llm-docs/` file to Lumina; the curator-continuity skill (SKILL.md, examples.md) changed and needs re-upload.** **VERIFICATION:** npm test 491/491 on the release candidate 17e3d6b8; e2e: ask-split 223/0, backup 31/0, chat 131/0, compare-all 364/0, constellation 182/0, constellation-density 9/0, constellation-focus 48/0, constellation-navigate 128/0, constellation-render 161/0, domain 129/0, family-walk 330/0, health-keyed-patch 93/0, home 28/0, mcp-bridge 52/0, projects 157/0, settings 87/0, setup 91/0, shared-brain 136/0, sync 90/0, what-they-read 37/0, wiki-health 3516/0, wizard-dismiss 92/0, world-v412 104/0; navigation 59/1 (G3 timing, 52 ms vs 50, as on main). Rehearsal: v4.16.0-wintest.1 caught a test that assumed a case-insensitive disk (Linux CI), fixed in 24db6fe0; v4.16.0-wintest.2: Linux red only on the changelog version order; Windows installer tests, one-line install, installer build and in-app update rehearsal green. |
| `v4.15.0` | **The word pass: one name per thing across the app, the server and MCP sentences, both skills, the README, every doc and `llm-docs/`, from the owner-approved glossary, with a new public `docs/glossary.md`; and the Handoffs timeline names a Claude Code save "Claude Code".** **Why.** The owner approved the glossary on 2026-12-10 (TERMINOLOGY-AUDIT D1–D10, plus two corrections: the onboarding panel is "Setup"; the three brains stay Your brain · Team's brain · Agents' brain) and asked that the app, the open-source docs and Lumina's docs change together in ONE release, before the Setup and orchestration screens are built in the final words. **What.** (1) Renames on every shown surface (on-disk names, routes, JSON and config keys, CSS ids, view ids, MCP tool and argument names unchanged; still 24 tools): Documents / Foundational documents → Foundations; People & things · Ideas · Sources → Entities · Concepts · Summaries; Ask's "Sources · N" → Cited pages; Sync / Push / Pull on Backup → Backup · Back up now · Send only / Get only · Send this computer's folder / Start from GitHub's copy, and Backup's ⓘ says it is two-way and deletions reach the other computers; Shared Brain: Synthesis → Combine, collective → shared wiki, cohort/contributor → group/member, mirror → your read-only copy, Push/Pull → Send / Get updates, admin/invite token → admin/invite code; a GitHub token is always named with its job; note / journal → handoff / Save history; another tool / your tool → agent harness; Resumes → Can continue; Ingest → Add a source; Compile to wiki / Keep → Save to wiki; MCP bridge → MCP server; machine → computer; AI key → API key; knowledge base → knowledge folder; New question → New conversation; "your wiki" for everything → your knowledge; Getting started → Setup; orphans → pages nothing links to; dismissed → Left as is; "session" only for an agent's run; the Claude app's own chat stays "chat" (never Ask). (2) `shared/words.js` is the app-wide source of shown words with `RETIRED_WORDS` (the glossary's Never-say column); two new guards: `test-glossary-ui` lexes every string `src/public/next` can show, `test-glossary-server` every server sentence, MCP description and skill line (whole template literals), each with a narrow allow-list that may not hold a stale entry. (3) Docs: README compacted (836 → about 315 lines; install moved verbatim to `docs/install.md`, long-form sections to `docs/product-overview.md` / `docs/working-state.md`), user-guide headings match the in-app guide links, `docs/errors.md` and `llm-docs/curator-errors.md` regenerated, new public `docs/glossary.md` with a Coming next section (Agent, Spec, Tasks, task states, Activity, Orchestrator, Worker, Team project, messages); every `llm-docs/` file within budget, none grew net. (4) Fixes: the Handoffs lane named a Claude Code save "Claude app" (the route sent the PLACE's label; now `labelOf(harnessId)` with `rowId` kept as the place, pinned at the route in test-handoffs-route §4); v4.14.2 re-audit LOW 1 (an open harness on an idle project read "None set up · Not yet"; now "N connected, waiting for the project's folder") and LOW 2 (harness row and drawer follow `folderOnlyOnIdleProject`); a handoff's `computer identity:` note prefix is accepted beside `machine identity:`. **Deliberately NOT changed (the Setup release changes them with a one-press update):** `shared/agent-instructions.js` (sha-frozen first paragraph; changing any paragraph marks every user's instructions file out of date) and the agent-read headings `## Standing brief` / `## Journal —` in `context-markdown.js` and `resume-prompt.js`; `docs/spec/working-state-v1.md` keeps its technical words. **Proven.** Mutations, each restored by `cp` with a sha256 check: test-glossary-ui 11 + 3 + 1 red (incl. an emptied list, a stale allow entry, comment and tag stripping, label-colon and `re-` compounds, a lone "Re-ingest"); test-glossary-server 8 + 3 + 3 red (incl. a line-based reader, a stale allow entry, the 24-tool check); the lane label (old `labelOf(rowId || harnessId)`) 2 red; the three fixes 14 red in test-needs-one-count §7. About 120 test files and 18 e2e scripts re-pointed to the new words (named in the commit bodies; the audit found assertion counts unchanged in all 186 changed scripts). **Audit chain.** Fable audit of 98161c19: SHIP AFTER FIXES (MAJOR the lane label from the route; MAJOR the docs called the connection checklist "System check" and broke 46 anchors; minors: guard holes, a broken rename-dialog sentence, a wrong "handoffs" in the reinstall message, server guard stale entries and Chat/Compile survivors, tray fixture drift, loosened pins, agent-read headings), fixed in fix1-code/fix1-docs; the e2e run found a wrong rename (Home called the Claude app's chat "its Ask"), fixed in fix2. Re-audit of 93a19c6a: SHIP AFTER FIXES, no blocker (R1–R8, R10: llm-docs "System check" survivors, docs quoting retired UI sentences, a map-view refusal, server "your wiki"/"chat model", Test on my knowledge, a guard hole, a byline), fixed in fix3. **KNOWN AND UNFIXED.** (a) Re-audit R9: agent-read prose says "brief" and "save history" under the kept headings `## Standing brief` and `## Journal —` (Setup release). (b) The tray keeps "agent tools" (character budgets). (c) "notes" remains where it means pages (Map, "Notes · …" in add results); "Resuming — the one line to learn" stays as a guide heading and explainer link. (d) e2e-navigation G1 x4 (blank frame) and G3 (median) fail on this machine on main 610c720f too: timing, not this release. (e) The 1 MB user guide had a mechanical pass plus targeted proofreading, not a full human read. (f) The v4.14.2 items (Home folders drawer without real-pointer e2e; `prjSidebarMark` modelled only) are unchanged. **The owner must re-upload the Claude skills** (my-curator: SKILL.md, examples.md, maintenance.md, shared-brain.md; curator-continuity: SKILL.md, brief-authority.md, examples.md) **and EVERY `llm-docs/` file to Lumina.** **VERIFICATION:** npm test 479/479 on 3c4acda5+7ebec6d1 (fix3) and on 98161c19; e2e on the integration branch: ask-split 223/0, backup 31/0, chat 131/0, compare-all 364/0, constellation 182/0, constellation-density 9/0, constellation-focus 48/0, constellation-navigate 128/0, constellation-render 161/0, domain 128/0, family-walk 330/0, health-keyed-patch 93/0, home 28/0, mcp-bridge 52/0, projects 157/0, settings 87/0, shared-brain 136/0, sync 90/0, what-they-read 37/0, wiki-health 3513/0, wizard-dismiss 92/0, world-v412 104/0; navigation 58/2 (timing, same on main). Rehearsal: v4.15.0-wintest.1 caught a Windows-only CI cross-check still pinning "keeps your notes" (`scripts/ci-win-app.mjs`, not in npm test), re-pointed to the knowledge-folder sentence in ca1e3a91; v4.15.0-wintest.2: Linux red only on the changelog version order, Windows installer tests, one-line install, installer build and in-app update rehearsal green. |

- **Version:** 4.16.0
