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
cloud/               — Phone & web's server (a Cloudflare Worker, v4.21.0): worker/* (source, the OAuth
                       library vendored), dist/worker.mjs (built by scripts/build-cloud.mjs, committed)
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
- Setup is ONE right-side, non-modal, dismissible panel ("Setup · N left", v4.17.1: what Setup can fix on THIS computer, one answer for the head, the rail and Home — `views/setup/left.js`) and the ONLY place that sets anything up (v4.17.0; pages show, Setup does): counts are per computer ("What you came for" decides which sections count), no Home Setup chip, and a not-ready required section is a Home Needs-you row with **Fix in Setup**; one word per state ("Needs you"), "this computer", never "this Mac"; opens on first launch for NEW users only; writes nothing when it opens. Wide (v4.20.0, from 800 px) it takes the whole window as a tree beside the rail, never a wider list. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- No `--text-dim` token; use `--text-2`. Undefined `var(--x)` fails silently — `test-css-tokens.js` guards it.
- Settings is one object page with FOUR tabs (General · AI model & keys · Knowledge folder · Trash), no sidebar (`noSidebar: true`), preferences only: no Agents tab, no Show Setup, no second Pro switch or theme, no GitHub token (v4.20.0: Setup › GitHub access). What an agent harness needs is ONE chapter (user-guide §5b); every other doc points to it. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- One control per action per screen, mechanically (v4.17.0, A25): `test-one-control-per-action` (G1 two controls or doors for one action, G2 one control type per label, G7 one medium primary) renders the real views in Simple and Pro; `test-kit-adoption` (G3) is a ratchet over hand-written buttons, inline styles and private row classes; allow-lists only shrink. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- The boot guard lives in `index.html`, not `app.js`.
- **One answer to "in step?" and to "can it continue?" (v4.19.0):** `shared/arrivals.js` never says "kept in step" without an arrival; another person's time is "as of their last update". A read of a project here proves **Can continue** like a save; **Ready to start** replaces "Not here yet". A name never stands alone (`test-names-introduced.js`). → [full](docs/dev/decisions-app.md#v4190-team-screens-the-widget-one-answer-for-in-step-ready-to-start)
- **The widget is three answers (needs you, who is working where, last heard from), one reading (`glance.js`), one level, off by default, no timer, file watch or request of its own** (v4.19.0). It reads and never writes. → [full](docs/dev/decisions-app.md#v4190-team-screens-the-widget-one-answer-for-in-step-ready-to-start)
- ONE Pro switch (`uiDetail`, `shared/pro.js`; this computer only): two layouts, one data model — a warning, cost, refusal, confirm or outcome is NEVER Pro-only; every task finishes in Simple (`test-pro-guard.js`, `data-never-pro`). → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- **One look for states and calls to action (v4.21.0, owner H4):** a state's colour comes only from `STATE_COLOURS` (`shared/status.js`, `marker.css`, `test-state-colours.js`); every press that fixes or updates is `stateDoor()`'s action chip (◆ · action · ›, amber), an empty ring means only "not yet"; drawing only: data kinds and every Needs-you count are unchanged (A9); the same fix is never pressed from two rows (`fixLivesOnThing`). → [full](docs/dev/decisions-app.md#v4210-one-table-for-states-and-calls-to-action-the-agent-harnesses-tab-owner-h4)
- **"Agent harness" everywhere, Simple and Pro** (owner P6-D0): the app an AI agent runs in, glossed on first use; "tools" means only the MCP tools; read-first words are Always read / When needed / Hidden; on-disk and API names unchanged. → [full](docs/dev/decisions-app.md#product-shape-and-ui)

### App lifecycle → [decisions-app.md#app-lifecycle-install-and-update](docs/dev/decisions-app.md#app-lifecycle-install-and-update)
- No Stop button and no `/api/shutdown`; the server runs until quit. Restart uses `process.execPath`.
- Auto-update = `git fetch` + `git reset --hard origin/main` + `npm install` + `build-app.sh`; `main` auto-updates real machines.
- Absolute node path embedded in the AppleScript; `install.sh` auto-provisions Node and git.
- Plain semver, no pre-release suffixes.
- GitHub's release list is read only by `fetchReleaseList()` (route and desktop resolver): 8 s for the answer, then 15 s for the body; a body that does not arrive in full is a network failure ("try again"), `unexpected-response` only for a parsed wrong shape; `per_page=10` (v4.2.2).
- **Idle cost is a release requirement (v4.19.0):** run `scripts/resource-gate.mjs` before a release; budgets only go down; `/api` is `no-store`; the desktop app keeps no web cache. → [full](docs/dev/decisions-app.md)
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
- **One page for every GitHub token (v4.20.0, F66):** Setup › GitHub access; every other page shows the state and leads there. One read-only token per GitHub owner (`githubReadTokens`); a new token replaces the old one only after GitHub confirmed what it must do, an unknown answer never counts as "opens"; no part of a token in an answer, page, log, address or file; the app asks GitHub only while a person looks. → [full](docs/dev/decisions-app.md#v4200-github-access-one-page-for-every-github-token-f66)
- Check entry (`POST /api/mcp/install/check-entry`) runs only this app's launcher or this app's own `node` (REALPATH of `process.execPath`) + THIS install's `mcp/server.js` (`vetEntry`); never the entry's `env`; body `{id}` only. → [full](docs/dev/decisions-app.md#security-credentials-and-user-data-paths)
- Git runs ARGV-ONLY: `git()` in `sync.js` is `execFile` with an argument array and refuses a string, so no folder name, URL or token is ever read by a shell (v4.1.2).
- A settings file (`.curator-config.json`, `.sharedbrain-config.json`) that exists but cannot be read is NEVER overwritten: a 0600 copy `<file>.unreadable-<sha12>` is kept, every write is refused `config_unreadable` (409), and only the user's Start fresh sets it aside (v4.1.2).
- The Setup installer is the ONLY writer of another application's files (owner-approved 2026-12-11): on the person's press, after a preview, only its own MCP key / skill folders / CLAUDE.md section; backup first, compare-and-swap, undoable 30 days; never a hook, never a commit; its one unpressed write is the daily prune of its own 30-day-old backup copies (`config-backup-prune.js`). → [full](docs/dev/decisions-app.md#security-credentials-and-user-data-paths)

### Tests and CI → [decisions-app.md#tests-and-ci](docs/dev/decisions-app.md#tests-and-ci)
- `npm test` = offline suites only (manifest: `scripts/run-tests.js`; `node scripts/run-tests.js <suite.js>` runs named ones and reports files left behind); every new suite goes in its OFFLINE or LIVE array. Live suites retry once; transient provider errors are inconclusive.
- Isolate a suite's domains dir with `__setDomainsDirOverride()`; anything that spawns a server uses `CURATOR_TEST_USER_DATA_DIR`. `npm test` never touches a real credential file.
- Assert behaviour, not the presence of a line of source; give a clever test a dumb cross-check; prove a guard by MUTATION.
- An e2e press that stands for a user's click hit-tests with real pointer events at coordinates (`elementFromPoint` + CDP mouse events), never `el.click()`, and waits for the page to stand still first (`settled`; CONTRIBUTING › End-to-end rules) (v4.5.0: chat presses dead, suites green).
- System Check is read-only with respect to user data.

### Wiki write pipeline and Health → [decisions-knowledge.md#wiki-write-pipeline-and-health](docs/dev/decisions-knowledge.md#wiki-write-pipeline-and-health)
- A wiki page has ONE spelling, `folder/slug.md`, on every system: `relPathOf` in `page-path.js`, never a bare `path.relative` for a path that is compared, kept or shown (`test-page-path.js`). → [full](docs/dev/decisions-knowledge.md)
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
- Exact-name reuse never overwrites: old text stays and new wording is added only when mostly new (threshold 0.5, notice on drop), except `compile_to_wiki` (`authored`): a list item, or text in a section the page lacks, is left out only when the page holds it word for word; a source with the same sha256 already completed leaves existing pages byte-identical.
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
- **Team projects (v4.19.0):** for people who trust each other. One branch per person and computer; another person's copy is followed ONLY after GitHub names the account that pushed it (O1); `team-record.js` (every press, Accept included) is reachable from `routes/team.js` and `server.js` only, never from `mcp/`, the CLI, the lane or the transport; a task starts only after its person reads it and presses Accept; what leaves is `buildTeamBranch()`'s allow-list, never the brief, full handoffs or pages. A 403/404 from GitHub is asked once more and is `team-not-yet` until 3 tries over 4 minutes say otherwise; a request to plan takes one answer; a second computer needs its own token (same account only). Chapter: [architecture](docs/architecture.md#team-projects-team-recordjs-sharedbrain-teamjs-team-viewjs-v4190). → [full](docs/dev/decisions-knowledge.md#v4190-team-projects-the-transport-and-who-pushed)
- Record files (`.raw-manifest.jsonl`, `.health-dismissed.jsonl`, `log.md`, state journals, and `project.json`'s `team` key (`team-merge.js`)) are re-merged after git's merge as a three-way set of records (`sync-records.js`, `reconcileRecordFiles`), never `-X theirs` and never `merge=union`; wiki pages and `index.md` are never listed.
- **One settle step after every merge (v4.20.0, `settleMerge`):** a handoff keeps its LATER save whole (also over a text saved after a stop); any other file both computers changed keeps git's text and this computer's beside it (`<file>.kept-…`, never removed by Backup, said in the result); git's own renames stand, only a guess across two projects of one domain's `state/` is put back; "changed since the merge" is git's answer (line endings), and blobs are read in one process, never per file; a stopped merge is settled (a change beats a deletion) or put back and refused in one sentence, and one an older version left is finished, never refused for ever. → [full](docs/dev/decisions-knowledge.md#sync-and-shared-brain)

### The MCP → [decisions-agents.md#my-curator-mcp](docs/dev/decisions-agents.md#my-curator-mcp)
- The MCP is a full read+write client of the SAME brain functions; count tools from `mcp/tools/index.js`, never from prose.
- Every mutating tool calls `refuseIfReadonly()`; tools that write WIKI pages also call `invalidateGraph()`; the working-state writers (`save_working_state`, `save_project_brief`, `save_foundation`) deliberately do NOT. Derive each list from the call sites. → [full](docs/dev/decisions-agents.md#my-curator-mcp)
- Any `src/brain/` module reachable from `mcp/` must never write to stdout (diagnostics go to stderr).
- `get_index` is paged (≤ 60 KB per reply; views `index` and `pages`, `type`, `slugs`); a small index with no arguments stays byte-identical markdown. `indexDrift` is app-only over MCP.
- Responses are budgeted in tokens (400 KB cap, progressive trim); path traversal is refused at `resolveInsideBase()` and at the tool arguments.
- The usage log is content-free, outside `domains/`, and nothing branches on `clientInfo`.
- The agent instructions are four separately pinned paragraphs (the first frozen, sha-pinned), delivered by `get_project_context` as `agent_instructions` (v4.17.1); a project's CLAUDE.md / AGENTS.md holds only the short section (`SECTION_TEMPLATE`), and an update keeps the person's own words.
- **No new MCP tool for Team projects (v4.19.0):** an agent gets accepted tasks only, another person's text labelled in the same object before it, cleaned and bounded, and no reply says how to accept; a pull request reaches an agent only as `#n` or the project's own (else `pr_elsewhere`, words); a seventh pinned paragraph (`TEAM_PARAGRAPH`) only in a Team project. Setup installs BOTH skills for every role (`skillsAnswer()`). → [full](docs/dev/decisions-agents.md#v4190-team-projects-in-the-mcp-and-the-memory-layer)
- The skill and the tool descriptions are the two canonical sources of MCP behaviour rules — change both; no `<placeholder>` in a skill description.
- **Phone & web (v4.21.0) is a second, READ-ONLY MCP server** on the person's OWN Cloudflare account (`cloud/`): 13 read tools whose words are copied from `mcp/tools/index.js` at build (`build-cloud.mjs`; `CLOUD_TOOLS` + `NEVER_IN_CLOUD` name every local tool once), answered from the index `cloud-index.js` builds and `cloud-publish.js` pushes to the hidden branch `curator-cloud` after a Backup push, only when it is on (off: Backup byte-identical to v4.20.0); sign-in by a pairing code; the Cloudflare token is never kept; the local MCP is unchanged. → [full](docs/dev/decisions-agents.md#v4210-phone--web-a-second-mcp-server-that-only-reads)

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

**This table is this project's memory.** The **1 newest release** is below in full. Every earlier release — **291 rows**, back
to `v2.4.2` — is preserved
**byte-for-byte** in **[CHANGELOG-ARCHIVE.md](CHANGELOG-ARCHIVE.md)**, and indexed one line each in
**[docs/dev/release-index.md](docs/dev/release-index.md)**. Nothing has been deleted or
shortened; the older rows have only moved out of the auto-loaded file.

**The row cap is 1** (`const CAP` in `scripts/test-changelog-completeness.js`; lowered from 6, then 3: six rows alone were 39 KB). A release adds its own row; when the table is AT the cap, the release first moves the OLDEST row to the top of CHANGELOG-ARCHIVE.md's table byte-for-byte, adds that row's one-line index entry at the top of `docs/dev/release-index.md`, and updates the three counts (here and in the archive's header). `npm test` and `release.js` both refuse a second row.

**Read the newest rows first** — they carry the measurements and the *KNOWN AND
UNFIXED* items most likely to still be live. Then, before you change anything
with a history (a guard, a prompt, a fallback chain, a money or write path),
find it in the index and **open its full row in the archive**. An index line is
a pointer, never the record: a row that reads like noise is very often the only
surviving explanation of why something is the way it is.

| Commit | What it fixed |
|---|---|
| `v4.21.0` | **Claude & ChatGPT on your phone and the web: your own read-only server on your own free Cloudflare account; Setup's flows with one action row; Claude Code in the terminal as its own agent harness; rename and delete repaired; a new Home with one map of where your knowledge moves; the Agent harnesses tab and Settings in the app's one shape; a false "Another Curator is running" on Windows ended.** **Why.** The owner asked to read the brain from the Claude and ChatGPT phone apps without a hosted service of ours (his phone tests first: a connector added on claude.ai answers in the Claude phone app, one added on chatgpt.com in the ChatGPT phone app). His findings on v4.20.0 (H1 to H5): the Claude Code terminal read as connected because the Claude app's Code tab was; a renamed and deleted project still said "has changes to commit" (nine rename/delete faults); the Agent harnesses tab had three designs for one kind of fact and ran off its edge when narrow; Home needed one picture of how knowledge moves, the local MCP and the cloud included. A fresh Windows install said "Another Curator is running… (the Mac app on port 53071)". The live acceptance on a real Cloudflare free account (W1 to W21) then found a Backup connect refused for a false reason (W1), a green Backup that GitHub did not hold (W2), Claude & ChatGPT blocked for every real user by the display form of the Backup address (W5), buttons on three different left edges (W3, W6, W7, W11, W14, W17 to W20), no Copy and no "one code signs in one app" (W10, W13), a search CPU six times its gate (W16) and no as-of line ChatGPT keeps (W15). **What.** (1) **Claude & ChatGPT** (was "Phone & web"; Setup › Connect your AI agent, subtitle "on your phone and the web"): a self-custodial Cloudflare Worker deployed by the app on the person's own free account (the Cloudflare token is used once and never kept; one pre-filled token link), signed in to by claude.ai and chatgpt.com through OAuth (vendored `workers-oauth-provider` 1.5.0, pinned by sha256) with an 8-digit pairing code the desktop shows (one code signs in one app; Copy; five tries counted in a Durable Object `PairingGate`, one call at a time); 13 read tools plus ChatGPT's `search`/`fetch`, every answer saying "as of backup …" (also inside `search`'s `as_of` and at the end of `fetch`'s text, W15); nothing can be written from there. The Worker reads an index the desktop publishes after each Backup to the hidden branch `curator-cloud` of the person's own Backup repository (format 3: 4 KB shards, slug files, search cards, footer words made at publish time; a parented chain cut after 30 publishes or 7 days; only ticked domains, never a Shared Brain copy); a read-only GitHub token of its own in GitHub access; Change domains; Sign out every app; Update when the server is older (`WORKER_CONTRACT` 4); **Remove** deletes the server and the branch (a fresh Cloudflare token; a branch that could not be deleted is noted and "Remove the rest" finishes it without one), and a computer the removal has not reached never makes the branch again. The Backup address is read from the saved remote, not its display form (W5). (2) **Setup's one action-row rule** (the approved redesign, W3, W6, W7, W10 to W14, W17 to W20): controls of one numbered step stay in that step; the flow's actions are ONE row at the content's edge with one primary, Back inside it, a destructive action as its own quiet button, no second control for one exit; applied to Claude & ChatGPT, Backup › Connect and GitHub access; guarded by `test-setup-flows` §9 (shrink-only allow-list: `instructions-all`, `fix-all`, `remove`). (3) **Claude Code in the terminal is its own agent harness** (H1): "Not connected in the terminal" until its own Connect (`claude mcp add --scope user`); W4: a call or save named claude-code while only the Claude app is connected is the Claude app's (its Code tab), never the terminal's, through ONE session-to-row step (`connected`) on Home, Computers, the Connect checklist and open bridges. (4) **Rename and delete** (H2, nine faults; audit I4, I5): "has changes to commit" read from facts each time; the folder record follows the project in the store, goes to the Trash and back; a delete takes its former names; a new project of an old name starts clean; Setup refuses a project that is not here. (5) **Home** (H5, design A): Needs you, Who is working where, then ONE map "How your knowledge moves" by place (this computer, your GitHub, elsewhere: other computers, your team, Claude & ChatGPT) with one door per node, scale caps and a growth path; no new timer; Home waits for Setup's first whole reading (layout shift 1 run in 4 → 0). (6) **Agent harnesses tab** (H3, H4, design B): two sections, each fact once; one state colour table (`STATE_COLOURS`) and ONE action chip for every press that fixes something (`stateDoor`). (7) **Settings** in the app's one shape: a heading and a card of kit rows per part, ⓘ beside the title. (8) **Windows "Another Curator is running"**: a record counts only when its port answers as that Curator with that pid (one local request, ≤ 700 ms, no timer); stale records are removed; the app is named by its platform. (9) **Backup connect** (W1, W2; audit N-I1, N-I2): a repository with history but no files is joined (only with no merge base); Merge — keep both pushes the first backup, through push()'s own deletion check, and sets an earlier connect's commit aside; Setup's Backup is green only when GitHub has it. (10) **Resource budgets**: page-load git 59 → 40 (budget lowered 56 → 46), Setup idle CPU back under 45 s. Docs: user guide §15c "Your brain on your phone" step by step and §5d what is new; new `llm-docs/curator-phone-and-web.md`; skills stamped 4.21.0. **Proven.** Live acceptance WP8 on 2026-12-20 on a real Cloudflare free account, a test Backup repository and the real claude.ai, chatgpt.com, Claude and ChatGPT phone apps: the Durable Object deployed on the free plan; claude.ai detected the OAuth sign-in (leave "OAuth (Detected)" and Claude's own OAuth client, never No sign-in); both signed in with their own pairing codes; cross-domain search, a page and a project's brief and handoff answered on both phones with the as-of line (Claude); Remove left no server, no branch and no cloud ref. Fable audits: first 0 blockers, 5 important (I1 500 parallel guesses passed the five-try limit; I2 to I5), all closed and re-proven by the auditor's own probes (I1 in real workerd: 500 at once, 0 signed in); the audit of the WP8 fixes found N-I1 (a connect could empty the folder) and N-I2 (an unguarded push), closed in dee71f56 and re-audited 0 blockers, 0 important. Eight guards that had no red test now have one, each mutation red; `test-phone-flow` 6 mutations red; the CPU guard (`test-cloud-worker` §10) 4 mutations red. CPU in workerd, interleaved on the demo brain (8 domains, 6,598 pages), format 2 → 3: cold isolate cross-domain search p50/p99 30.9/34.9 → 17.3/20.6 ms, first after a backup 10.0/15.2 → 5.9/10.3, warm p50 2.6 → 1.8; bytes parsed per first search ~880 → ~300 KB; answers unchanged (parity 2,103 calls; 960 calls on the demo brain, 0 differences). Live Cloudflare analytics before the fix (format 2): 343 requests, 0 errors, 0 exceeded-CPU, p50 3.6 to 4.2 ms, p99 49.6 ms, max 72.7 ms. **LAST RUN** (ad561d59): offline 607 of 607 (22.6 min); e2e-projects 146/0, setup-left 74/0, setup-wide 116/0, home 58/0; press-everything (ad561d59, 2 computers) 842 screens, 2,329 presses, 0 dead, 0 failing, 27 "covered" warnings (36 covered presses, all pro·dark·900 in Setup, as in v4.20.0), 62 skipped for budget (117.5 min). On 80388d9b (the gate night; the three later commits are the test-sync-hygiene comment move and the W4 one-step fix): settings 73, sync 86, backup passed, shared-brain 140, wiki-health 3,513, team-people 133: 0 failed; press-everything with Claude & ChatGPT set up (seeded) 320 screens, 550 presses, 0 dead, 4 grouped 502s (below); "Remove the rest" left (seeded) 320 screens, 526 presses, 0 dead, 0 failing. Resource gate within budget, standard / Claude & ChatGPT ON: no window 6.1 / 2.9 s CPU and 160.8 / 5.4 KB per idle hour, 68 / 65 MB; page-load git 40 of 46 (both); Home idle 16.3 / 18.9 s CPU, git 30 of 30 (both), 75 / 76 MB; Setup idle 44.7 / 42.9 of 45 s, git 524 of 900, 83 / 89 MB; 0 storable replies; drawing 0.0 to 0.9 % of a core against 1.0 (both); `--state long` 30.3 min: heap slope 0.3 MB/h, end over warm-up 1.4 MB, handles -4, MCP +1.5 MB. Claude & ChatGPT on adds nothing measurable to idle cost. **KNOWN AND UNFIXED / NOT TESTED.** **M1: a stranger who knows the server's address can keep blocking NEW sign-ins** (five posts burn the code and lock for 15 minutes; a new code lifts it); apps already signed in keep working and nothing can be read. M2 (`/register` can use up the free plan's 1,000 daily KV writes; sign-in and refresh fail until the next day), M6 (a slow GitHub holds Backup's answer while the index publishes), M7 (the local Backup repository grows with every publish, not measured), M11 (a new same-name project shows the old one's read proof), M14 (Windows timing of the instance probe; to start once on the owner's Windows PC). A cold isolate costs more than the free plan's 10 ms of CPU (projected ~26 to 30 ms on Cloudflare; the floor of any tool ~13 to 15 ms lives in the OAuth library and the first compile): live 0 exceeded at a 73 ms max, but Cloudflare may answer Error 1102 on a large brain; Workers Paid is the remedy; the live speed was not measured again after format 3. Merge — keep both can replace a local credential-shaped file such as `.env` with GitHub's copy when the repository already holds one (pre-existing, for v4.21.1). Per-app sign-in on the Connected page deferred to v4.21.1. The flows `instructions-all`, `fix-all` and `remove` are on the action-row allow-list. The press-everything 502s in the Claude & ChatGPT set-up world are the sealed test network answering every outside request 503 (the route's designed answer for an unreachable server). The open-connection Code-tab mapping is not test-proven; ChatGPT's as-of line not checked in the real app after W15; the Fable minors R-M1 to R-M5, N-M2, N-M4, N-M5. Setup idle CPU 44.7 of 45 s (99 %) and Home git 30 of 30 per idle hour. Not run on Linux or Windows beyond CI, in the packaged app, or with two real computers on Claude & ChatGPT. **Owner re-uploads:** both skill zips (stamp 4.21.0) and ALL eight `llm-docs/curator-*.md` files, including the new `curator-phone-and-web.md`, to Lumina. **VERIFICATION:** The packaged Mac app was not built and run apart for this release, and Claude & ChatGPT was not set up from a packaged app. GitHub rehearsal v4.21.0-wintest.1 on 2c9eeacb (this row before its VERIFICATION line): desktop build gate, Windows installer build, Windows in-app update rehearsal, Windows one-line install, Windows installer tests and dependency audit green; Linux offline 606 of 607, the one red `test-changelog-completeness` (the version order release.js's bump closes); the local `release.js 4.21.0 --dry-run` on the same commit, in a throwaway clone, read the same 606 of 607 and every other check green (on main, clean, 143 ahead of origin/main and 0 behind, no tag or release branch, row present, versions agree, suite counts match). M14 (the instance probe's timing) still to start once on the owner's Windows PC. |

- **Version:** 4.21.0
