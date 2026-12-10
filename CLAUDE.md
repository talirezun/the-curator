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
`get_project_context` with project "curator" and read the standing brief and latest
handoff before acting. When the user says continue or resume, or you come back after a
pause, call `get_project_context` again before acting — another tool or computer may have
saved since. SAVE with `save_working_state` under project "curator" with the
`scope` argument set to your tool's name — "claude-code" if you are Claude Code,
"antigravity" if you are Antigravity, "opencode" if you are opencode, otherwise your
tool's own name, lowercase and hyphenated. Pass `scope` explicitly every time, and never
save under another tool's scope. Save after every material
decision, at least every ten tool calls, and ALWAYS before you stop; a save overwrites,
so send the complete state each time. Pass `harness` as that same name and `model` as
your exact model id if you know it (omit it otherwise — never search files for it), and
record the `seen` map as `foundations_read`.

This project also keeps foundations — canonical documents such as its architecture and firm
decisions — that travel with it. `get_project_context` is the call that returns them with
the brief and handoff, so make it your first action of the session, before you read code
or run anything. Its `seen` map holds their hashes: passing that back as `foundations_read`
on every save is how the next session learns which of them changed.

Some foundations may be skeletons — prompts, not facts; the document says so
at the top. As you learn the project, fill each one and save it with
`save_foundation` (`commissioned_by_owner: true` — this block is the owner's
commission). If the project has a repository, export the filled
foundations into its `docs/` folder on the first commit.

Foundations marked "read first" arrive with their text; the rest arrive as an index.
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
- First run is a non-blocking, dismissible two-door panel (`views/onboarding.js`), never a wizard; its trigger reads config keys only, never `.env`.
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

**This table is this project's memory.** The **3 newest releases** are below in full. Every earlier release — **278 rows**, back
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
| `v4.14.2` | **Home and the sidebar agree on what needs you: a folder need only for a project in use on this computer, two or more folder needs grouped into one row, one count everywhere, and a save named by the harness that wrote it.** **Why.** The owner's check of live v4.14.1: Home listed 5 identical "This project's folder is not set on MacBook Pro" needs; the Agents' brain sidebar showed ◆ on 8 projects (including ones idle 2–3 months) while Home said 5; OpenCode vanished from a project's Agent harnesses grid; the same harness read "Claude Code" and "Claude app (Code tab)". **What.** (1) A folder need counts only for a project in use on this computer (C-3, `projectUse` from `attachInUse` in `src/routes/setup.js`, open connections excluded); an idle project's folder fact goes to Set up later, never ◆. (2) Two or more folder needs are ONE Home row "N projects have no folder on ‹computer›" with "Set the folders…" opening a list drawer (`home/page.js` `foldersDrawerBody`, `home.js` `openFoldersDrawer`). (3) One count, `HM.needsCount`, drives the header sentence, the Needs-you badge and the rail's Home mark; Home's kept-reading cap raised 8 → 60 so it covers the projects the sidebar does. (4) Harnesses used on other projects (`usedElsewhere`) are listed under Set up later instead of vanishing. (5) A save is named by the harness that wrote it ("Claude Code") everywhere handoffs appear; the Code tab is a place (`savePlace`, "Claude Code · Claude app · Code tab"); "Claude app · Code tab" stays the app row's name; the user guide is updated in three places. **Proven.** Commits `0f092f06` and a suite-count follow-up; new suite `test-needs-one-count` (22 checks, one world: header, badge, rail, card and sidebar agree); mutations M1–M6 all red (folder clause 1, grouping 6, needsCount 4, usedElsewhere 1, saveWho 1, projectUse open connections 1), each restored by `cp` with a sha256 check; `test-in-use-count` and `test-projects-page` re-pointed. **Audit chain.** Short Fable audit of main..fix-4142: SHIP AFTER FIXES (1 MAJOR: a harness added on this computer made every idle project "in use"; 2 MAJOR: the project page still said "1 needs a step" while Home and the sidebar said 0; 3 a v4.14.1 kept reading without `projectUse` counted as in use; 4 unpinned wiring; 5 a stale comment), fixed in 6bfcc9aa (`addedTools: []` for `projectUse`, `folderOnlyOnIdleProject` in `harnessState` and `hereCell`, the old per-harness rule when `projectUse` is absent, pins through the real route; 8 of 8 mutations red, restored by `cp` with sha256). Re-audit of 6bfcc9aa: SHIP, with two LOW wording residuals (below). **KNOWN AND UNFIXED.** Re-audit LOW 1: for a harness open on an idle project with no folder, the Connect line reads "None set up on this computer yet · Not yet" (no ◆, no count, but untrue). Re-audit LOW 2: the harness rows and the harness drawer do not ask `folderOnlyOnIdleProject`, so the drawer can say "Needs you" where the pick says off (detail level only). The new Home folders drawer has no real-pointer e2e (model and markup tests only); the sidebar's `prjSidebarMark` is modelled, not exercised directly; the glossary word pass (v4.15.0) is still pending, e.g. "documents" in the New project drawer; `llm-docs` unchanged, so no Lumina re-upload from this release. **VERIFICATION:** npm test 476/477 on the fix commit (the one red, check-doc-suite-counts, fixed by the follow-up and re-run 11/0); e2e-home 28/0, e2e-projects 157/0, e2e-world-v412 104/0. |
| `v4.14.1` | **Agents' brain finished after the v4.14.0 audit: Rename works again on Agents' brain and Home, `seen` and `foundations_read` hold only documents delivered whole, a handoff stamped before 4.14.1 re-sends its other documents once, the harness drawer tells the truth, Home's needs no longer wait for a visit, "In use now" is per project, and "+ New project" and "Set the folder" are drawers.** **Why.** An independent Fable audit of Agents' brain on v4.14.0 found no blocker, 7 MAJOR and 8 MINOR findings. The owner asked to finish the Agents' brain section; this release is the audit's finish list, built before the orchestration work (owner decisions of 2026-12-10). **What.** (M1) Rename (this computer) was dead on Agents' brain and Home since v4.12.0 (a missing mount token); fixed, with real-pointer e2e presses on both pages. (M2) `seen` and `foundations_read` held documents that were never delivered, so the next session got no text and reported "0 changed"; they now hold only documents delivered whole, plus the caller's unchanged `seen_hashes` (spec working-state-v1 §8 and §11). (M2 heal) a handoff stamped `Curator:` below 4.14.1, or missing or unreadable, is trusted only for read-first entries and the rest are re-sent once; the stamp is compared with `versionAtLeast`, which fails closed (this replaces a clock cutoff; re-audit R1, fixed in 4856500a). (Fix round 2, F1) a false "N changed since the last handoff" on read-first projects; changed now means only a held slug with a different hash. (M3, M4) the harness drawer for "Connected · entry not found" shows an unknown state (grey, no ◆, no button) with a true sentence; a connected harness whose settings file is absent reads "Connected, proven by its save". (M5) Home's needs no longer depend on visits: `GET /api/memory/projects/needs-summary` runs in the background (at most once per 5 min, never blocking, the 12 newest projects, keeping the last answer on failure) and Home polls while it says `computing`; a 5 s tolerance (`SAME_CHECK_MS`) removes a 1 ms race. (M6) "In use now" is per project (`sessionTouchesProject`, `lastProject`); presence gains `projects[]` with `inUseNow`, `lastUsedAt` and `harnesses`. (M7) "+ New project" is a drawer inside Agents' brain (slug as typed, checked while typing, domain choice, trailing separators trimmed, lands on the created project); "Set the folder…" is a drawer from any tab. (m1 to m8) "Every save" uses the timeline's window and counts physical computers (`physicalComputerCount`); screen-reader counts; "note" becomes "handoff", the computer's name replaces "this Mac", "another tool" becomes "another agent harness"; at 375 px each grid cell names its computer and wraps; `project.md` and `project.json` are reserved scope names (`reserved-scope`), and a cut brief says so with both sizes; an older own save is said as a graded age. Also a say-once pass (one need count per screen, one "Project folder · not set" chip, the timeline legend moved into the ⓘ); F4 (owner): Add a brain lists every brain, with "Added · Remove" on those already in; CLAUDE.md's MCP rule names which tools call `invalidateGraph`. **Proven.** Mutation tables are in the commit bodies, each restored by `cp` with a sha256 check: pa-back 10 of 10 red; pa-front 17 of 17 red; fix round 2 7 of 7 red; R1 3 of 3 red. New suites `test-agents-brain-backend` (47) and `test-agents-brain-front` (50). Retired or re-pinned pins are named in the commit bodies. **Audit chain.** Fable audit of f51df26d: SHIP AFTER FIXES (F1 MAJOR, the false changed count; F2 to F8 minors). Re-audit of 7fdbec69: SHIP, with R1 MINOR (the heal keyed on a date already past), fixed in 4856500a. **KNOWN AND UNFIXED.** (a) Test seam: `CURATOR_TEST_TRUST_HANDOFF_SEEN=1` lets five suites skip the heal over handoffs their own pre-bump tree wrote; it is unset in production, the heal is pinned in test-agents-brain-backend, and it can go once the tree is stamped 4.14.1 or later. (b) A handoff saved by a not-yet-updated computer is healed again on the next read (by design: it fails closed). (c) Not built from the audit: polish items 4 to 12; timeline lane names at 375 px; the Pro "note" strings in setup-check.js and the leftover "tool" and "Session start" words in explainers.js and words.js (the glossary word pass, v4.15.0); the MCP brief limit (about 32,714 bytes) is still above the app editor's 32,479 (only a cut warning was added); `seen` across pages is not re-examined; the needs-summary covers the 12 newest projects only. (d) Earlier releases: the items from v4.12 to v4.13 listed by the audit (F7, F9, F10, F11, the presence-forget order, the inert planner readers, the "could not be read" manifest line) are still live. **The owner must re-upload EVERY `llm-docs/` file to Lumina** (changed: `curator-agent-memory.md`). **VERIFICATION: npm test 476/476 on the final code 5ae7b103 (and on 7fdbec69); e2e-projects 157/0 on 5ae7b103; e2e-home 28/0 and e2e-what-they-read 37/0 earlier on pa-int.** |
| `v4.14.0` | **The Map release: a 3D map of the brain beside Ask, with answer focus (the pages an answer read are lit and numbered), Select and ask, layers and a light map; Ask plans which pages to read, then reads them with the chosen model; "latest" and "in month" questions select by publication date.** **Why.** The owner asked for the brain to be seen as a network beside the answers, for Ask to answer "latest N" and month questions correctly, and for Ask's answers to reach the MCP baseline (Sonnet 24 PASS / 7 PARTIAL / 0 FAIL and Opus 26 / 4 / 1 on the same 31 questions through the MCP). The Constellation lineage and the Ask redesign (branch `ask-int`), the Map layers (J/K) and integration (A1 to A8) were built on the release branch `map-int`. v4.13.0 (`7af30a68`) was merged in with `git merge --no-ff` (`658aed26`), never rebased. **What.** (1) **Constellation:** a 3D map where pages are dots and `[[links]]` are lines, the same network Obsidian draws, shown beside Ask ("Show the map" / "Hide the map" in the Ask head). The answer's "This answer is on the map ✓" button re-fits the camera to the answer, even after the map was moved; Full screen is available, and phones get a full-screen bar. (2) **Answer focus:** the pages the answer read and quoted are lit and numbered with the same numbers as Sources; other pages go faint; the camera fits once when the answer settles, re-fits once on Full screen enter or leave and once after the stage is resized by more than 6 %, unless the user moved the map. Restore, New question and Clear the map keep the focus. Every quoted page is titled; up to 12 labels are shown, with "12 of N labelled · all in Sources"; earlier answers are "half-lit". (3) **Navigation:** zoom into nodes, a click on a dot opens its card with a free "Ask about this page ›", the breadcrumb "Whole brain", key 0 (camera only). (4) **Select and ask (CN-24):** a Select mode makes a selection of pages and Ask is asked only about them; selection asks are never date-ranked. (5) **Layers (MAP-1 to MAP-16):** switches for Summaries, Entities and Concepts; a switched-off type is drawn faint (about 15 %), never removed; quoted, numbered and selected pages are always kept; Custom layers. (6) **Keep your research (CN-26):** the Save ▾ menu in the Ask head saves the research back into the wiki; the map has Keep ▾; "Show Research". (7) **Light map (LM-1 to LM-8):** the map follows the app's light and dark theme with a light stage (#EFF1F7); each domain keeps its own colour in both themes; switching is live. (8) **Ask "plan, then read":** step 1, a planning model with limited thinking picks the pages from compact cards of every page; step 2, the pages are read in that order with a fair share of the reading budget (Key Facts first) and the chosen model answers. Both calls are priced and the cost is shown as a range before the send. If planning fails, Ask falls back to keyword search and says so. Planning defaults per provider: gemini-3.7-flash, claude-haiku-5-5, kimi-k2 (`PLANNING_DEFAULTS` in `src/brain/llm.js`). (9) **Recommended models:** `RECOMMENDED_ASK_MODELS` (gemini-3.7-flash, claude-sonnet-5-5, kimi-k2) carry a "Recommended for Ask" tag in the picker; the default stays gemini-3.5-flash-lite; a light model shows an info note; the model never changes silently; gemini-3.7-flash Lite is not in the registry. (10) **"Latest" questions:** "my latest N" and "in month M" select by date (newest first, the kind of date stated, today's date given to the model; `src/brain/chat-date-select.js`); `chat-differs.js` finds values that differ between pages; a page's own date in its opening is read structurally in `src/brain/chat-cards.js` and a missed one falls back to the added day. (11) **Publication dates:** `published:` is recorded at ingest ONLY when the source states the date (a labelled line, `.md` frontmatter or a byline); a month-only date is stored as YYYY-MM; dates are never guessed. Existing pages get a free, previewed, undoable Wiki-health repair, "Add publication dates", with a Health row "N summaries state when they were published · Add…"; mirrors (`shared-*`) are refused; pages from an external brain show `created:` / `date:` as "added". (12) **Ask layout:** the sidebar is titled "Ask" and its button is "New question"; Ask stays pinned so the end of a long answer is not hidden under the composer, with a "↓ End of answer" button if the user scrolled up. (13) **Error wording:** "Start a New question" becomes "press New question". **Proven.** Live quality gate (gate v2, the bar the owner delegated: as good as the MCP baseline) on a copy of the owner's own brain, 31 questions. Run 4: Flash Lite 11 / 19 / 1, 3.5 Flash 16 / 15 / 0 (estimated). Run 5 with gemini-3.7-flash answers: 23 PASS / 8 PARTIAL / 0 FAIL; "latest five" 3 of 3; counts 31 of 31; map numbered and in view 31 of 31; titled 27 of 31 (the disclosed 12-label budget counts as titled, by the orchestrator's ruling); about $0.028 and 24 s per question (about $0.056 after the 3.7 Flash promotion ends 2027-01-01); Flash Lite about 14 of 31 in 7 s; the planner (3.7 Flash) averages about 250 output tokens and 3.3 s. Total live spend this release about $4.57 of the owner's $5 budget. Regression on the same copy after fix round 6: own dates 7 to 7, the newest five the same slugs, every card's sortKey identical to the previous round's. Fix-round guards proven by mutation, each restored by `cp` with a sha256 check: round 6 11 of 11 red, round 6b 12 of 12 red, round 6c 3 of 3 red. Retired or changed fixtures are named in the commit bodies. Stale pins on main were re-pointed (`9b8cefd2`, merged `16a6dbee`): e2e-compare-all 364 / 0, e2e-family-walk 330 / 0, e2e-wizard-dismiss 92 / 0 (these three were already red on main v4.13.0 `7af30a68` after shipped wording changed). e2e-health-keyed-patch was rewritten for the one-list Health (fix-khp `564feaee`: 10/2 → 93/0; retired pins named in its commit body; mutations: morph patch off red 18, merge without its question red 4, a free repair sent twice red 1). **Audit chain.** Full independent audit of `e1966703` onward (`AUDIT-map-release`): SHIP AFTER FIXES. Audit 2 and audit 3: SHIP AFTER FIXES; A1 MAJOR the own date (a date stated about the subject of the page is not its publication date), A2 the planning call's thinking parameter sent to Sonnet and Opus 5.5 (fixed; trade-off below), A3 the topic and period of a dated question, A4 five pins. Re-audit of `9c21fe0b..50b4ff43`: SHIP AFTER FIXES; R1 MAJOR the own-date residual, R2 a topic that emptied a period, R3 two-letter topics, R4 a cancel-during-retry pin. Re-audit of fix round 6 (`2fdd3bfa`): SHIP AFTER FIXES; S1 MAJOR four families of own-date false positives, S2 the plural prefix. Section 6b re-audit: SHIP, with T1 MINOR (labelled lines anywhere in a page) and T2 to T6 LOW. Fix round 6 (`2fdd3bfa`, `5961f245`, `5cbabd35`, merged `2bccf99f`) answered S1 by rebuilding own-date detection structurally: position (the first two body lines within 400 characters and the first Key Facts line; labelled lines only in that opening), subject (the kind at sentence start with at most one title-case modifier, or a "From X to Y" series phrase, This / Our / My, or a dating verb; a possessive, a lowercase or another determiner refuses), what may follow the date (only an end, "by…", "for…"), a date inside the kind's own parenthesis followed only by an ending, and an abbreviation-aware sentence start; it fails safe. R2 a topic found in none of a period's sources falls back to the period's sources under a truthful header (`DATE_TOPIC_MISSED_HEADER`); R3 AI, EU and UX are case-sensitive whole words and stems of three letters or fewer after the s-strip match whole words only. **KNOWN AND UNFIXED.** (a) Own date, residual: a realistic false positive needs a telegraphic "‹Name› ‹kind›" subject in the opening (6b T3 to T5 LOW, for example "Study by researchers covers March 2020." or a bare "Released 14 March 2023." opening line); the exception for a parenthesis that names its dating verb ("(PDF dated …)") is not mutation-pinned; false negatives fail safe to the added day ("First published…", "Last updated…", "Report by …, June 2023"). (b) The R2 fallback hands over the whole period for a topic never mentioned (the header is truthful). (c) A2 trade-off: a Sonnet or Opus 5.5 planning pick plans with adaptive thinking up to 12,288 output tokens, priced per call; whether the pre-send range includes that cost was not checked. (d) The early return in CN-22 relies on every position or colour change rebuilding the graph or calling `applyLit(-1)`; checked by code reading only. (e) The live planner was never tested on Anthropic (claude-haiku-5-5) or OpenRouter (kimi-k2); Kimi K2 is recommended unmeasured. (f) gemini-3.7-flash Lite is not in the registry; the default stays gemini-3.5-flash-lite. (g) Health's Compare all: the time for Flash Lite 3.5 is unmeasured (`health-ai.js` gives a measured time only for gemini-2.5-flash-lite), so the confirm says the time is not known. (h) MCP `get_index` does not return `published` yet; dots coloured by page type come in the next release; the accuracy initiative's timing is undecided. (i) Light map: a composited frame after dark, light, dark differs by 4 to 6 px, delta up to 6/255, under translucent overlays; the legend is clipped in its own box at 375 px; the light identity rungs sit closer to amber and success green (slot 2 is 17 delta-E from amber, slot 4 is 10 from success green); the owner has not yet confirmed. (j) In Pro at 1280 to 1400 px the composer's Model pill may wrap to a second row. (k) Ask recency scoring keeps old first-heading words; selection asks are never date-ranked. (l) e2e-navigation G3 (50 ms median) flakes under load. **The owner must re-upload EVERY `llm-docs/` file to Lumina** (changed: `curator-user-guide.md`, `curator-overview.md`, `curator-errors.md`, `README.md`). **VERIFICATION: npm test 473/474 on `50b4ff43` and on `792ea830` (the one red is test-changelog-completeness, by design before the version bump). Browser suites on `50b4ff43`: e2e-ask-split 223/0, e2e-backup 31/0, e2e-chat 131/0, e2e-constellation 182/0, e2e-constellation-density 9/0, e2e-constellation-focus 48/0, e2e-domain 128/0, e2e-home 27/0, e2e-navigation 60/0, e2e-projects 153/0, e2e-settings 87/0, e2e-shared-brain 136/0, e2e-sync 90/0, e2e-what-they-read 36/0, e2e-wiki-health 3513/0, e2e-world-v412 104/0, e2e-mcp-bridge pass; on `792ea830`: e2e-chat 131/0, e2e-ask-split 223/0. e2e-constellation-navigate 128/0 and e2e-constellation-render 161/0 (on 50b4ff43). On the final code `7a2a76b4`: npm test 473/474 (the one red is test-changelog-completeness's version order, by design until the bump), e2e-health-keyed-patch 93/0, e2e-compare-all 364/0, e2e-family-walk 330/0, e2e-wizard-dismiss 92/0 (all four red on main v4.13.0 before this release's re-pointing).** |

- **Version:** 4.14.1
