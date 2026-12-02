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
- Every mutating tool calls `refuseIfReadonly()` and `invalidateGraph()` — derive the mutator list from those call sites.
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

**This table is this project's memory.** The **3 newest releases** are below in full. Every earlier release — **269 rows**, back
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
| `v4.10.1` | **An instruction block with your own additions reads "current, with your edits" instead of "older", and the block names the domain when the project's name is in more than one domain.** **Why.** The owner's real project showed "CLAUDE.md has older Curator instructions" for a block he had edited on purpose. The project name exists in two Curator domains, so a call without the domain is refused as ambiguous; he had added `domain "projects"` inline to the two calls. The check read that as an old block. A teammate's note sat outside the block and was already ignored. **What.** (`245b2e5`, `5d3de4c`, `47691ea`, `14fddbd`, `4282147`; fix round `846da90`, `fddba87`, `f769741`.) (1) **The composed block names the domain at both calls when the project name is ambiguous.** `projectNameHits` is the one rule shared with `resolveProject`; it covers `ambiguousProjectNames()`, `renderTemplate` with `domainNeeded`, the setup payload's `domainNeeded` / `nameInDomains`, the memory rows, the Domain page's Copy and the CLI's `--print-instructions`. An unambiguous name stays byte-identical, and the TEMPLATE sha pin is unchanged. (2) **The check has three states:** current; **current, with your edits** (every word of paragraph 1 in order, by LCS alignment, and the domain named when it is needed; it reads Ready); **older** (words missing, or `reason: 'domain-missing'`). Only paragraph 1 is compared. A comma or emphasis attached to a word counts as an edit; a full stop and case do not. (3) **A bounded `blockDiff`:** every addition up to 8,000 chars with the omitted counts said, negations always listed and marked, bidi controls shown as code points. It appears in the evidence ("…and N more"), the file route and the reader. (4) **M1, the ambiguity scan is memoised** on a cross-process signature of the folders (30 s TTL). Medians at 30 domains x 50 projects (base / unmemoised / final, ms): `GET /api/memory/` 483 / 697 / 485; `/:domain/projects` 21.4 / 240 / 26.1; setup payload 69.0 / 288 / 80.1; file read 32.6 / 253 / 41.0. **Audit chain.** An independent Fable 5.2 audit of `4282147`: **SHIP AFTER FIXES**, no blocker, no XSS, no data-safety defect. **M1** the uncached scan cost about +200 ms per request at 30 x 50; **M2** additions hidden past the caps while the docs said never; **M3** the route wiring unpinned (mutations A15 and A6 survived); minors: a double comma "edits,,", a comma or emphasis edit reading older, an insertion in the lead sentence, bidi passthrough. The fix round fixed all of them; 19 mutations red, and the orchestrator re-ran A15 himself (red 125/3, restored by copy, sha256 verified). Docs: user guide, api-reference, decisions-app, llm-docs user-guide and agent-memory; CONTRIBUTING's suite count. **Proven.** New offline `scripts/test-instruction-block-edits.js` (128 checks) with fixtures `scripts/fixtures/agent-instructions/history.json` (the block's three past versions, byte-identical to git) and `edited-claude-md.md` (synthetic); `test-toast` gained 4 checks. The orchestrator also ran the check read-only against the owner's real CLAUDE.md: it reads current + edited, and the diff names the one inline addition. **KNOWN AND UNFIXED.** The ambiguous wording is UNMEASURED with real agents. A `###` heading inside paragraph 1 does not end the block. The first lead sentence in a file wins. `listAllProjects`' 200-project cap is shared with the resolver. The first request after a change pays one full scan (about 220 ms at 30 x 50). The edited and domain-missing states are not exercised by any e2e suite. **The owner must re-upload EVERY `llm-docs/` file to Lumina.** **VERIFICATION: 400 offline suites, 399 passed / 1 failed on the final candidate `98604de` (the orchestrator's own run on main; the only red is test-changelog-completeness, by design before the version bump); the builder's run on `f769741` 400/400; `test-instruction-block-edits` 128/0 and `e2e-projects` 105/0 on `f769741` (orchestrator); `e2e-settings` 78/0 and `e2e-projects` 105/0 on `4282147` (auditor); mutation A15 re-run by the orchestrator red 125/3, restored by copy, sha256 verified.** Independent Fable 5.2 audit SHIP AFTER FIXES → fix round. Rehearsal tag v4.10.0-wintest.1 on the final commit; CI at release. |
| `v4.10.0` | **Phase 6 begins: kit v2 (the three brains, five states, one button system, icons, seven visual components, five page bands, the right-side drawer, the page-language contract) and Projects rebuilt as Your agents' brain — the relay of saves, who resumes from it, the honest readiness grid, one needs-you band, tabs Now · Agent harnesses · Starting kit, "agent harness" everywhere.** **Why.** Phase 6 of the owner-approved design unification. The owner approved round 2 of the visual system on 2026-12-01 ("Approve round 2"; the hand-off's `system.md`, `cheatsheet.png` and mockups 01–06 are the acceptance pictures, kept outside the repo): *if two things mean the same, they look the same; colour is never decoration; one primary per view; ⓘ explains, links go, buttons do.* Release 6.0 builds the foundation and rebuilds no page; release 6.1 is the first page on it, Projects, where v4.9.0's setup facts were right but the page read as a stack of cards: no picture of who saved last, no honest answer to "which agent harness can pick this up on this computer", and two sets of words. Owner decisions carried here: round 2 approved (2026-12-01); **keep the current app logo** (the kit draws none; the hand-off's three-linked-nodes mark is not used); **P6-D0, "agent harness" everywhere on screen, Simple and Pro** (replaces the 2026-11-27 "Agent in Simple, harness in Pro" words rule; on-disk and API names unchanged); the three-brains rail (Home · Your brain · Team's brain · Agents' brain) is approved but NOT in this release; and **2026-12-02 "Resumes, proven by its save"**. **What.** **6.0, the foundation** (`a08251a`, `0d5dcad`, `6272333`; fix round `04b3693`, `ebae6e1`; tests and docs on the branch): the three brains as chrome-only tokens (`--brain-you` / `-team` / `-agents`, each with `-tint` and `-line`, both themes, contrast recomputed by the contract suite) declared once per page with `data-brain`; **five states** (`status.js` `STATUS_KINDS`: ready, needs you, working, unknown, off, each shape + colour + word, `marker(kind, …)`); **one button system** (primary / secondary / quiet / danger; one primary per view) and the ⓘ toggletip (`infoTip`, `renderInfoMark`); the icon set; the marker / tag / count / chip parts; **seven visual components** in `shared/viz.js` (relay, readinessGrid, stackBar, flow, activity strip, …); **five page bands** (`shared/bands.js`: header, glance, needs-you, tabs, record); the **right-side drawer**; the dev kit page (`src/dev/kit/`, `CURATOR_KIT_PAGE=1`); and `scripts/test-page-language.js`, the page-language contract every rebuilt page is held to. Kit v1 is untouched and byte-identical (40,000 fuzzed option sets in the audit). **6.1, Projects as Your agents' brain** (`a732767`…`9a956cd`, `views/projects/{model,page}.js`): (1) header with the brain kicker, ONE sentence (`statusSentence`), **Connect an agent harness** (primary only when nothing needs you) and "···"; (2) ONE glance picture per tab — Now: the **relay** (the journal's saves as a chain per work-stream, the newest note marked) with "Who resumes from it · this ‹Mac›"; Agent harnesses: the **readiness grid** (harness × computer, four pips — connected · knows The Curator · knows this project · saved here, the proof — and a derived cell state that cannot be drawn green without that computer's own save); Starting kit: the stack bar; before a first save, the three-step rail; (3) ONE **needs-you band** per page — one row per problem, the reason first, exactly one fix, amber for needs-you only; (4) tabs **Now · Agent harnesses · Starting kit** (remembered `history`, `budget`, `computers` map to them); (5) the Record, folded; and the right-side **drawer** for a harness (checklist, evidence fold, Show the file; a reader opened from it returns focus to its row). Read-only server addition: the setup payload gains `relay` (`projectRelaySaves`, a pure function over the SAME scope read `savesByTool` already made; capped at 200 saves) and `saveScopeVerdict`; nothing under `mcp/`, `working-state.js` or `docs/spec/` changed, no on-disk or MCP format changed. **Audit chain.** (6.0 independent Fable 5.2 audit, HEAD `6272333`: **SHIP AFTER FIXES**, no blocker, no XSS in 60 hostile-string probes, v1 byte-identical.) **F1** the merge onto v4.9.1 was textually clean but red (both sides bumped CONTRIBUTING's suite count: 436 = 399 OFFLINE + 15 LIVE_CI + 22 LIVE_LOCAL). **F2** the readiness grid could still be made to lie (two computers both `here`, a non-boolean `here`, a string). F3–F6, m1–m10: contract blind spots and two visual defects on the kit page. (Fix round `04b3693`, `ebae6e1`, merge `d349cdb`, `3879799`: all fixed; pins for the wide pictures and a non-boolean `here`; 23 audit survivors red, 34 new mutants red.) (6.1 independent audit, HEAD `cd3eafa`: **SHIP AFTER FIXES**, no data-safety defect, 7 majors, 14 minors; npm 399/399, e2e-projects 97/0; 42 mutants, 38 red, 4 survive.) **S1/F1** the relay hid an off-chain save under a node of the chain and labelled it wrongly; **S2/F3** the one sentence, "Who resumes from it" and the grid used different meanings of "Resumes" (the sentence resumed from a NOTE); **S3** a mixed row and the folder said per harness; **F2** the relay was cut off at Pro 1440 and on a phone; **F4** another computer's grid cell said Resumes; **F5** focus on body after a drawer; **F6** another computer's wrong-name save drawn as this computer's need; **F7** two primaries on Projects. (Fix round `94cf0fa`, `45b91c1`, `c8f97d9`, `0dce07a`: the relay's geometry — an off-chain save on its own row, nodes nudged apart with the latest never moving, captions kept from touching, time marks thinned, a future save drawn at now; **"Resumes" has ONE meaning**, an agent harness on a computer where all four checks hold; the folder as ONE project-level item; another computer's cell says **Saved ‹age›**; the drawer hands focus back; every survivor pinned.) **Owner decision 2026-12-02, "Resumes, proven by its save"** (`729666c`, `6f7cddf`, `bfb9943`): a harness that saved this project from THIS computer under its own name within 7 days, and not stamped more than a day after the check, reads **Resumes** although the folder is not set; ONE place (`toolGuideSteps`' instructions step is `cant` with `why: 'no-folder'`, `provenSaveAt`) and everything else derives from it (card, row, sentence, Who resumes, grid, drawer head, Pro's table); the folder stays one needs-you item; checkable steps that FAIL still decide Needs you; a Ready card with a line unchecked for want of a folder does not fold, so Show the file stays on screen. (Focused re-audit of `bfb9943`: **SHIP AFTER FIXES** — no data-safety, security or never-hide regression; the Resumes rule held over 17 payloads × 6 variants, 231 cells, 0 disagreements; 26 mutants, 24 red, 2 survive.) **R1** the relay still hid saves under the latest node when three or more saves were close together (the normal working pattern; the S1 fix was right for two nodes only); **R2** the docs picture and its alt text showed the state before the owner's decision. (Final round `e903f9a`, `2f61fe5`, `d416a01`, `0285ba1`: **R1** the relay walks each row newest first with a running left edge, so no node covers another and x order is time order; a cluster that would pass the lane's start or drift more than about a day draws its older saves as one count node (×k), named with its count and span in the text alternative; pins for 3, 5, 13 in an hour, 30 in a day and a week of 18 at 660 and 480 px, and the drift limit proven by mutation; **R3–R9** a save stamped more than a day after the check proves nothing, the folder item whenever the folder is unset and a harness waits on it, another computer's wrong-name save a neutral grid cell, no doubled "Can't check here", RP7 and F7 pinned offline; **R2** the docs picture of the Projects page retaken from the synthetic demo workspace at HEAD, both alt texts saying what it shows.) Docs: decisions-app (the Kit v2 section, the 6.1 bullet, the 6.1 fix round, the Resumes rule), architecture, directory-map, api-reference (`relay`), user guide, llm-docs (user-guide, agent-memory); CONTRIBUTING 436 = 399 + 15 + 22. The `v4.8.0` row archived byte-for-byte. **Proven.** New offline `scripts/test-page-language.js` (the page-language contract: tokens and contrast, the five states, buttons, every part's escaping and its throws, the relay's geometry on the generated SVG, the grid's truth rule) and `test-kit-parts`, `test-agents-setup` §RP (the Resumes rule over the 17 real payloads and their folder-unset variants, 66 harness cells), `test-projects-page`, `test-agent-instructions` migrated to kit v2; LIVE_LOCAL `e2e-projects` 105/0 (the relay, the grid, the band, the drawer and its focus, at 1440 and 375, both modes; real pointer events). Mutations: every audit survivor red in each round, each restored by copy with a verified sha256 and read back, never git. **KNOWN AND UNFIXED.** The rail, Ask and Home are not yet changed: the three-brains rail, Team's brain, and the pages after Projects (6.2 Shared Brains · 6.3 Domain · 6.4 Chat save, Sync and Settings · 6.5 Home) are still on kit v1 and their old words. Settings › Agents and the reading-budget drawer still carry old words ("harness" in Pro, "Agent" in Simple). The docs screenshots of the Agents tab and the grid predate R5's neutral cell for another computer's wrong-name save. Another computer's setup (connection, skills, instructions) is unknowable from here (B2, v4.9.0 decision 7): another computer's cell says only what its last save proved. The folder a save came from is still unknown (B1). The e2e suites (`e2e-projects` and the rest) are LIVE_LOCAL, not in CI. The owner's 2026-12-02 harness-setup simplification (one entry per harness with surface tags, two doors, a one-press skills install) is approved and ships AFTER this release as its own step. **The owner must re-upload EVERY `llm-docs/` file to Lumina.** **VERIFICATION: 399 offline suites, 399 passed / 0 failed on `0285ba1` (the final-round builder), and the re-audit's own run on `bfb9943` 399/399; browser suites run one at a time: `e2e-projects` 105/0, `e2e-navigation` 56/0, `e2e-settings` 78/0, `e2e-domain` 63/0, `e2e-chat` 75/0, `e2e-sync` 91/0, `e2e-shared-brain` 81/0, `e2e-mcp-bridge` 52/0, `e2e-wiki-health` 3392/0 on the second run (the first run was 3391/1, the failing step not captured; a re-run with nothing changed was green, so it is recorded as a suspected timing flake), `e2e-wizard-dismiss` 98/0.** Independent Fable 5.2 audits (6.0 SHIP AFTER FIXES → fix round; 6.1 SHIP AFTER FIXES → fix round; owner Resumes rule; focused re-audit SHIP AFTER FIXES: R1 relay clusters, R2 docs picture → final round). Rehearsal tag v4.9.1-wintest.1 on the final commit; CI at release. |
| `v4.9.1` | **Chat › Save to wiki shows its progress and no longer blinks; Domain › Add's ingest report lines up with the drop field.** **Why.** Owner report, 2026-12-01: while a Save to wiki ran there was no sign of progress, and when it finished the whole app "blinked" (the chat thread repainted), which read as unstable; and on Domain › Add after an ingest the report sat misaligned with the drop field, at wide and at narrow widths. **What.** (`c77de60`; test pin `4ebb1bc`.) **Chat:** `compileLiveHtml` draws a progress card in the thread while the save runs (the activity ring, the phase and a ticking clock, `#chat-compile-elapsed`, which shares the clock's tabular, `--text-2` rule in `chat.css`); `placeCompileCard` puts the outcome IN PLACE of that progress card instead of re-rendering `#chat-thread`, so nothing else repaints. **Domain › Add:** layout-only rules in `ingest.css` (the first block of the right column takes no top margin; a report, live or restored, takes its grid cell instead of its own `max-width`); no colour, border or type change. Measured (`e2e-domain` §1b, before and after): at 1440 the tops were 412 / 392 and are now 258 / 258; stacked at 1100 the report was 640 against the field's 659 and is now 659 / 659; 375 unchanged. Docs: user guide and `llm-docs/curator-user-guide.md`. **Proven.** New offline `scripts/test-chat-compile-inplace.js` (18 checks); `test-next-chat-compile` 295, `test-next-compile-estimate` 266; `test-next-chat-waiting` 137/0 (its clock-rule pin now finds `#chat-think-elapsed` inside the grouped rule, proven red by removing `tabular-nums` and restored by copy); `e2e-chat` 75/0 with the new §3b and `e2e-domain` 63/0 with the new §1b; each new pin proven red by mutation (see the commit history). **KNOWN AND UNFIXED.** None known. `llm-docs/curator-user-guide.md` changed: **the owner must re-upload EVERY `llm-docs/` file to Lumina.** **VERIFICATION: 398 offline suites, 397 passed / 1 failed** on the final candidate `836cd23` (the only red is test-changelog-completeness, by design before the version bump); browser suites run one at a time under the machine guard on `c77de60` (later commits change only a test's CSS-rule matcher, docs and this row): `e2e-chat` 75/0, `e2e-domain` 63/0; `test-next-chat-waiting` 137/0 after its matcher fix (mutation red: tabular-nums removed → 136/1, restored by copy, sha256 verified). Rehearsal tag v4.9.0-wintest.1 on the final commit; CI at release. |

- **Version:** 4.10.1
