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
- Setup is ONE right-side, non-modal, dismissible panel ("Setup · N left", v4.17.1: what Setup can fix on THIS computer, one answer for the head, the rail and Home — `views/setup/left.js`) and the ONLY place that sets anything up (v4.17.0; pages show, Setup does): counts are per computer ("What you came for" decides which sections count), no Home Setup chip, and a not-ready required section is a Home Needs-you row with **Fix in Setup**; one word per state ("Needs you"), "this computer", never "this Mac"; opens on first launch for NEW users only; writes nothing when it opens. Wide (v4.20.0, from 800 px) it takes the whole window as a tree beside the rail, never a wider list. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- No `--text-dim` token; use `--text-2`. Undefined `var(--x)` fails silently — `test-css-tokens.js` guards it.
- Settings is one object page with FOUR tabs (General · AI model & keys · Knowledge folder · Trash), no sidebar (`noSidebar: true`), preferences only: no Agents tab, no Show Setup, no second Pro switch or theme, no GitHub token (v4.20.0: Setup › GitHub access). What an agent harness needs is ONE chapter (user-guide §5b); every other doc points to it. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- One control per action per screen, mechanically (v4.17.0, A25): `test-one-control-per-action` (G1 two controls or doors for one action, G2 one control type per label, G7 one medium primary) renders the real views in Simple and Pro; `test-kit-adoption` (G3) is a ratchet over hand-written buttons, inline styles and private row classes; allow-lists only shrink. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- The boot guard lives in `index.html`, not `app.js`.
- **One answer to "in step?" and to "can it continue?" (v4.19.0):** `shared/arrivals.js` never says "kept in step" without an arrival; another person's time is "as of their last update". A read of a project here proves **Can continue** like a save; **Ready to start** replaces "Not here yet". A name never stands alone (`test-names-introduced.js`). → [full](docs/dev/decisions-app.md#v4190-team-screens-the-widget-one-answer-for-in-step-ready-to-start)
- **The widget is three answers (needs you, who is working where, last heard from), one reading (`glance.js`), one level, off by default, no timer, file watch or request of its own** (v4.19.0). It reads and never writes. → [full](docs/dev/decisions-app.md#v4190-team-screens-the-widget-one-answer-for-in-step-ready-to-start)
- ONE Pro switch (`uiDetail`, `shared/pro.js`; this computer only): two layouts, one data model — a warning, cost, refusal, confirm or outcome is NEVER Pro-only; every task finishes in Simple (`test-pro-guard.js`, `data-never-pro`). → [full](docs/dev/decisions-app.md#product-shape-and-ui)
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

**This table is this project's memory.** The **1 newest release** is below in full. Every earlier release — **289 rows**, back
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
| `v4.19.0` | **Team projects for people who trust each other; a three-answer widget; a lighter app; the owner's findings F1 to F9 and F11 to F30 of the first real two-computer run.** **Why.** The owner asked for teams, a widget that answers three questions, a quieter app (a web cache of 842 MB that grew by a copy of the app per launch; 8.6 GB written in 8 h before v4.18.1) and every fault found on 2026-12-15 on two real computers and a real Windows PC. **What.** (1) Team projects (Setup, the project's Tasks tab, Team's brain): one branch per person and computer in the Shared Brain's GitHub repository (`sharedbrain-team.js`, REST); another person's copy is followed only after GitHub names the account that pushed it (O1); a task starts only after its person reads it and presses **Accept**, and exactly what was accepted is what the agent receives (`pr_elsewhere`); teammates see tasks, names and a short handoff, never the brief, full handoffs or pages; a second computer takes only a token of the same account; a removal, stop or leave made on two computers survives Backup (`team-merge.js`); a refused GitHub request is asked again before "no access". (2) The widget: off by default, one reading (`glance.js`), no timer of its own. (3) The lighter app: no web cache, a kept setup result written only when it changed, GitHub's answer stands one poll, a repeated Backup status asks 2 git processes not 7, `resource-gate.mjs` with budgets (memory at start: Mac and Windows 90 / 120 MB, Linux 125 / 150 MB, where the same modules read 94 / 114). (4) One answer for "in step" (`arrivals()`); a read proves **Can continue**; Setup installs both skills ("1 of 2 skills"). (5) The map says it is being prepared. (6) One page spelling on every system (`page-path.js`). (7) `compile_to_wiki` keeps a list item unless the page holds it word for word (`authored`); ingest and the app's compile keep the 0.5 rule. (8) `node scripts/run-tests.js <suite>` runs named suites through the cleaning runner; real names left the fixtures and docs. **Proven.** GitHub named the pushing account in every check in four live runs on 2026-12-15 (an organization, then a personal account). Independent audit, four looks: 0 blockers; the two real faults (a removal lost, a pull request not accepted) reproduced and closed (`test-team-merge`, `test-team-pr`, mutations red). Resource gate within budget (Setup 0 KB an hour, was 3,748; Home git 29.6 an hour against 30). **LAST RUN** (full run on 482cad9c): offline 573 of 574 (the one red, `test-kit-parts`, fixed afterwards); e2e-projects 146, home 52, shared-brain 140, world-v412 103, computers-agree 232, setup 116, setup-left 68, setup-wide 104, ask-split 223, team-people 133, real computer (a copy) 40, idle-writes 15, every constellation step: 0 failed; press-everything 2164 presses on 810 screens, 0 dead; resource gate normal and slow within budget; 408 pictures. **KNOWN AND UNFIXED / NOT TESTED.** Not run with two real people, a fine-grained token for the second person, a member who may only read, the widget in the real apps, the packaged app's memory, Windows page-path fix on the owner's PC, Linux; the 404 right after an invitation is accepted (cause unproven, tolerated). Open: ingest and the app's compile still lose a new point in the page's own vocabulary; audit items L1, L3, L6, N1 to N4, T1, T2; Home git budget met by scaling a 5-minute window; F9, F10. **Owner re-uploads:** both skill zips (stamp 4.19.0) and every changed llm-docs file to Lumina. **VERIFICATION:** the packaged Mac app, built and run apart on invented data: an old web cache of 732 files removed, its 7 neighbours kept, 8 KB written in 10 idle minutes, profile 1.9 MB. GitHub rehearsal v4.19.0-wintest.3: every job green; the full `npm test` on the release tree is in the commit message of the release. |

- **Version:** 4.19.0
