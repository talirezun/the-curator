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

- **Fable 5.2** (`claude-fable-5-2`, Agent tool `model: "fable"`): truly complex audits — independent reviews, security and data-safety audits, proven repros.
- **Opus 5.6** (`claude-opus-5-6`, `model: "opus"`): complex builds and read-only design passes. **Sonnet 5.6** (`claude-sonnet-5-6`, `model: "sonnet"`): mechanical work and builds already specified in depth.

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
                       wiki/{entities,concepts,summaries,index.md,log.md} · sources/ (full
                       text of each source, SYNCED) · state/ (working
                       state, SYNCED) · conversations/
docs/                — user docs; docs/spec/working-state-v1.md is the PUBLIC on-disk format;
                       docs/dev/ is this guide's moved full text
llm-docs/            — self-contained markdown written for language models (the website assistant)
```

---

## Standing rules — one line each, full text behind the link

### Product shape and UI → [decisions-app.md#product-shape-and-ui](docs/dev/decisions-app.md#product-shape-and-ui)
- No vector DB / embeddings: chat retrieval is query-driven in `chat.js` within fixed budgets (60 KB content, 12 KB catalogue, 50 pages).
- ONE look-up of a figure, date or name as text (`shared/detail-lookup.js`, v4.22.0) serves Ask, the MCP, the phone and the reader; it never rewrites a figure. Ask and ingest rank with `chat-tokens.js`, never Team's brain's tokenizer. → [full](docs/dev/decisions-knowledge.md#chat-and-compile)
- No React/Vue, no build step. The rail is Home · Your brain · Team's brain · Agents' brain, then Backup · Pro · Settings; names ONLY from `shared/brains.js`; Ask and Add are tabs/buttons, not rail views. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- The six design rules bind every view (`renderOverview`, one heading rule, step-body rule, `renderMonitor`, `identitySlotClass`/`domainIdentityClass`, `renderDepthCell`), plus the shared kit (`shared/format.js`, `status.js`, `notice.js`, `row.js`, `tabs.js`, `table.js`, `cur-fold`, `object-page.js`, `verbs.js`). → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- A warning, a cost or an outcome never sits behind a chevron (v3.16.1).
- JSON mode for ingest, text mode for chat. UI auto-refreshes after every mutation.
- Setup is ONE right-side, non-modal, dismissible panel ("Setup · N left", v4.17.1: what Setup can fix on THIS computer, one answer for the head, the rail and Home — `views/setup/left.js`) and the ONLY place that sets anything up (v4.17.0; pages show, Setup does): counts are per computer and only what needs the person (v4.22.0; updates never), no Home Setup chip, and what is left is a Home Needs-you row with **Fix in Setup**; one word per state ("Needs you"), "this computer", never "this Mac"; opens on first launch for NEW users only; writes nothing when it opens. Six blocks in one fixed order, narrow and wide (v4.22.0): a need never moves a row. Wide (from 800 px) takes the whole window beside the rail. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- No `--text-dim` token; use `--text-2`. Undefined `var(--x)` fails silently — `test-css-tokens.js` guards it.
- Settings is one object page with FOUR tabs (General · AI model & keys · Knowledge folder · Trash), no sidebar (`noSidebar: true`), preferences only: no Agents tab, no Show Setup, no second Pro switch or theme, no GitHub token (v4.20.0: Setup › GitHub access). What an agent harness needs is ONE chapter (user-guide §5b); every other doc points to it. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- One control per action per screen, mechanically (v4.17.0, A25): `test-one-control-per-action` (G1 two controls or doors for one action, G2 one control type per label, G7 one medium primary) renders the real views in Simple and Pro; `test-kit-adoption` (G3) is a ratchet over hand-written buttons, inline styles and private row classes; allow-lists only shrink. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- The boot guard lives in `index.html`, not `app.js`.
- **One answer to "in step?" and to "can it continue?" (v4.19.0):** `shared/arrivals.js` never says "kept in step" without an arrival; another person's time is "as of their last update". A read of a project here proves **Can continue** like a save; **Ready to start** replaces "Not here yet". A name never stands alone (`test-names-introduced.js`). → [full](docs/dev/decisions-app.md#v4190-team-screens-the-widget-one-answer-for-in-step-ready-to-start)
- **The widget is three answers (needs you, who is working where, last heard from), one reading (`glance.js`), one level, off by default, no timer, file watch or request of its own** (v4.19.0). It reads and never writes. → [full](docs/dev/decisions-app.md#v4190-team-screens-the-widget-one-answer-for-in-step-ready-to-start)
- **Something changed here (v4.22.0):** a successful write tells `curator:changed` once (`shared/changed.js`); Setup, Home and the rail read again; a new writing route is listed in it or in `test-changed.js`. A thing on screen moves only while the server says its step runs (`live-steps.js`); "backed up" is said before the phone's copy starts.
- **Two levels (v4.23.0):** ONE Pro switch (`uiDetail`, this computer only) and only HOME and the switch read it: off shows knowledge and the next thing to do, on shows all agents' work over time (`/api/work`); every other screen has ONE version; a need, warning, cost, refusal, confirm or outcome is never behind the switch or a chevron (`test-pro-guard.js`, `test-default-ceiling.js`); a project is one page. → [full](docs/dev/decisions-app.md#v4230-two-levels-a-new-home-one-page-per-project-pro-is-one-page)
- **One look for states and calls to action (v4.21.0, owner H4):** a state's colour comes only from `STATE_COLOURS` (`shared/status.js`, `marker.css`, `test-state-colours.js`); every press that fixes or updates is `stateDoor()`'s action chip (◆ · action · ›, amber), an empty ring means only "not yet"; drawing only: data kinds and every Needs-you count are unchanged (A9); the same fix is never pressed from two rows (`fixLivesOnThing`). → [full](docs/dev/decisions-app.md#v4210-one-table-for-states-and-calls-to-action-the-agent-harnesses-tab-owner-h4)
- **"Agent harness" everywhere** (owner P6-D0): the app an AI agent runs in, glossed on first use; "tools" means only the MCP tools; read-first words are Always read / When needed / Hidden; on-disk and API names unchanged. Exception: Your brain's door says AI app (v4.21.1). → [full](docs/dev/decisions-app.md#product-shape-and-ui)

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
- `writePage()` returns change records; `syncSummaryEntities` and `dedupBulletsKeepingText` are idempotent and always safe; `writePage` refuses `index.md`, `log.md`, `CLAUDE.md` without `appFile: true`.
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
- One PDF reader (`pdf-text.js`); the text is read before `raw/` is written, and kept whole in `<domain>/sources/` (synced, not a page). A planned page no reply held is asked for alone, then a marked stub. → [full](docs/dev/decisions-knowledge.md#ingest)
- The batch prompt's stable prefix must be byte-identical across batches, or caching silently costs more.
- An ingest checks it can write BEFORE its first paid call (`assertIngestCanWrite`) and never throws a paid result away after it; text sources are decoded by `decodeTextBuffer`, `raw/` keeps the original bytes. → [full](docs/dev/decisions-knowledge.md#ingest)
- An ingest fold redirects only a spelling variant (`isSpellingVariant`) and goes through the same no-lost-line guarantee; Jaccard folding is retired.
- Exact-name reuse never overwrites: old text stays and new wording is added only when mostly new (threshold 0.5, notice on drop), except `compile_to_wiki` (`authored`): a list item, or text in a section the page lacks, is left out only when the page holds it word for word; a source with the same sha256 already completed leaves existing pages byte-identical.
- The `index.md` embedded in the outline and single-pass prompts is capped at `INDEX_PROMPT_BUDGET_CHARS` (150,000) by `indexForPrompt`, inside the builders; under the cap the prompt is byte-identical, nothing the model produced is dropped. → [full](docs/dev/decisions-knowledge.md#ingest)
- A stub is recognised by its whole shape, by one function (`isUnwrittenPage`), and is never written onto a page that is there; pages not written are said on the source's row, with one priced press that writes exactly those (v4.22.0).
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
- Combine asks no model: two facts that disagree are both shown with who sent each (v4.22.0). Synthesis treats contribution payloads as a trust boundary; identity comes from the storage path; `shared-*` mirrors are read-only everywhere.
- The admin token is shown ONCE; GitHub APIs are eventually consistent — never read-after-write on a correctness path; a truncated tree THROWS.
- A prior version is content or `null`, never `''`; pages that never reached the collective are never diffed.
- `push()`, `pull()` and `setup()` all guard their commit.
- An existing `shared-<slug>` folder without `CLAUDE.md` that holds files is never adopted as a mirror; `POST /save` never adds or changes an admin token on an existing connection (only creation sets one, only rotate changes it) (v4.1.2).
- The knowledge folder cannot change while Sync is connected (routes refuse `sync-connected`); `push()`/`pull()` refuse `folder-changed` unless the folder matches `curator.workTree`; a failed connect leaves the install as it found it. → [full](docs/dev/decisions-knowledge.md#sync-and-shared-brain)
- A file Backup leaves out (originals, keys, own rules) is copied beside itself as `<file>.kept-here-…` before GitHub's of the same name replaces it (`mergeKeepingUntracked`, both merges); that copy is never sent. A kept source text is one per source and is replaced, not asked about.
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
- **Phone & web (v4.21.0) is a second, READ-ONLY MCP server** on the person's OWN Cloudflare account (`cloud/`): 13 read tools whose words are copied from `mcp/tools/index.js` at build (`build-cloud.mjs`; `CLOUD_TOOLS` + `NEVER_IN_CLOUD` name every local tool once), answered from the index `cloud-index.js` builds and `cloud-publish.js` pushes to the hidden branch `curator-cloud` as a job beside the backup, only when it is on (off: Backup byte-identical to v4.20.0); sign-in by a pairing code; the Cloudflare token is never kept; the local MCP is unchanged. → [full](docs/dev/decisions-agents.md#v4210-phone--web-a-second-mcp-server-that-only-reads)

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

**This table is this project's memory.** The **1 newest release** is below in full. Every earlier release — **293 rows**, back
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
| `v4.22.0` | **"Exact": details are kept on the way in and found on the way out: PDF tables, the full text of every source, one exact look-up for Ask, agents and the phone; Team's brain shows both facts; Setup in layers, and a backup you can watch.** **Why.** Eight read-only audits of v4.21.1 before the app is offered to the wide public. Figures in PDF tables ran together before the AI saw them; about half of the details a person would want were missing from a source's summary (small samples); no part of the app looked up a figure or a date, and Ask could not read an original; Combine in Team's brain could drop a fact on a model's verdict; Get updates could replace a file Backup leaves out (originals, `.env`) without a copy; a stranger could use up the phone server's daily writes. The owner's own phone test added a backup that turned for almost 4 minutes without a word and a phone copy older than the handoffs beside it. **What.** (1) **In.** One PDF reader (`pdf-text.js`): cells stay apart, pages without text are named before the first paid call. A planned page the AI left out is asked for alone (at most 5 extra calls a source), then stands as a marked stub; the source's row says "35 pages not written" with one priced press, **Write them**, that stops at 120% of its upper price and never touches a page that holds text. An AI reply can no longer replace a domain's `index.md` or `log.md`; files that are not text are refused before the first paid call; CSV is accepted. (2) **The full text of every source** is kept in `<domain>/sources/`, one text a source, and goes with Backup to the person's own GitHub; sources added earlier only after a press in Wiki health (free, no AI). (3) **Out.** One look-up of figures, dates, names and identifiers (`shared/detail-lookup.js`) serves Ask, the MCP and the phone; it replaces the rare-word block and four excerpt rules, and changes no ranking; a cited source opens at its line; `compile_to_wiki` takes `source_text` and names the source's figures that stand on no page. (4) **Memory and Team's brain.** The handoff before this one is kept on every overwrite (`previous.md`), every cut is said, a worker can report **Done**. Combine asks no model: two facts that disagree both stand, with who sent each. (5) **Backup** copies a left-out file to `<file>.kept-here-…` before GitHub's replaces it (this closes v4.21.0's "keep both can replace a local `.env`"); a replaced source text is no deletion; the page is a live picture; a backup ends when GitHub has the notes, and the phone's copy is a job beside it in a thread of its own (longest block of the app 463 ms before, 4 ms now, one run each on 6,000 synthetic pages). (6) **Claude & ChatGPT** (server version 5, now **My Curator Cloud MCP**): sign-ins started by strangers stop at 30 a day before anything is written (M2 closed); five wrong codes end only the page they were typed on, no 15-minute lock; the app shows which app signed in; answers say how old the pages and the handoffs are; any of the person's computers renews the phone's copy. (7) **Setup** has six blocks in one fixed order (owner; replaces "what needs something stands first"); a key, a domain, a project or a connection shows everywhere at once instead of after up to 20 s or a reload (0.1 to 1.0 s, synthetic, almost empty brain). (8) **The Map** is lowered only when the map itself is slow, one level at a time, and tries again after an hour (P16, P17); a moving map lays the page out once a frame instead of three times; behind an answer the brain stays faintly lit. (9) **Lighter**: git facts kept 10 minutes, no process listing each minute on Windows, unused languages and library files out of the app. A Mac update without a checksum is refused; the main window gets no camera, microphone or location. (10) **Money**: Gemini's hidden reasoning is counted (one paid run had read 20% too low). (11) The user guide is under GitHub's display limit again, split into four pages. Also P15's first part, Antigravity with more than one settings file, save times instead of arrival times on Home, and an agent's question first on Home. **Proven.** Ran by the builders: 400 random drawn tables with every cell exact; `test-exact-doors` (the same details in through the app and through an agent, out through Ask's prompt and the MCP, on a small and a 3,500-page synthetic brain); real git between two computers, with the app killed while copies are made. Paid test, 70 questions on a copy of a real domain, Gemini, $4.22 of $10: details that stand only in an original 0 of 10 before, 7 of 10 now; on a page 44 of 50 before, 47 now (not a proven difference); no invented figure; run on b2c5e406, before the last look-up fixes. Four Fable audits: F1 14 important (7 on accuracy, 5 on memory, 2 on the phone server); F2 1 blocker (the phone's copy of a small brain failed from the second one on) and 9 important; F3 0 blockers, 2 important; F4 1 blocker (**Write them** replaced a page that held real text) and 3 important, its re-check: ship. All closed except those named below. **LAST RUN** (38b671a7, the last commit that changes code; after it only the skills' stamp, its list and this row): offline 625 of 627 there, the two red ones (`test-skills-versions`, `test-p15-claude-app-skills`) waited for the stamp and are green with it; 627 of 627 on Linux at 0957a7e1, the stamped commit; e2e on 85f65d7c and 9939fa01, each red one repeated after its fix: ask-split 223, backup 31, backup-live 73, backup-two 18, button-centring 44, chat 131, cited-line 10, compare-all 364, computers-agree 115 and 172 (two and three computers), constellation 182, -density 11, -focus 50, -navigate 128, -render 164, -small 45, domain 130, family-walk 330, first-screen 13, health-keyed-patch 93, home 60, instant 110, phone-picture 75, plan-reader 24, projects 146, rail-still 9, settings 74, setup 117, setup-left 80, setup-outcome 40, setup-wide 144, shared-brain 140, sync 86, team-people 133, what-they-read 37, wiki-health 3513, wizard-dismiss 95, world-v412 104: 0 failed; **e2e-navigation is red on one check, G3** (new content in sight within a median of 50 ms; the limit was not changed), and v4.21.1 is red on it too: side by side 53, 59 and 56 ms against 58, 55 and 56.5 there; press-everything (2 computers, 97.9 min) 586 screens, 2,064 presses, 0 dead, 0 failing requests, 23 "covered" warnings, 44 skipped for budget; resource gate within budget on the repeat on a quiet Mac: the first run, beside other work, had 3 small overruns (Setup CPU 46.4 of 45 s; written, fast lane 177 of 64 KB and Home 182 of 150 KB, a single write of the Map's cache that fell into the window); repeated: Setup idle 39.7 and 36.2 of 45 s, git 30 of 150; fast lane 7.4 of 15 s; Home 16.9 of 22 s, git 30 of 30, page load 40 of 46 git; no window 3.5 of 10 s, 64 MB; drawing 0.3 to 0.8 % against 1.0; 0 storable replies; `--state long` was not run (budgets lowered: Setup git 900 to 150, Home CPU 30 to 22 s, memory on a Mac 200 to 110 MB with a window; new state `lane`). Built Mac app: both chips built from 0957a7e1, `check-built-app` 593 files, all there and unchanged, every module loads, signature whole, 279 MB (v4.21.1: 370). Run on the Apple chip with data, HOME and profile of its own, only `fetch` replaced (Cloudflare, GitHub's API, Gemini), real pointer presses, a local git repository: first launch with empty data 7 checks; Claude & ChatGPT set up and a one-page brain backed up five times in a row, each time main and the phone's copy both had the change, the same with 500 pages; a PDF printed by Chrome, its table read cell by cell, pages, original and full text kept, the cited source opened at its line (14 checks each, 0 failed); the packaged MCP server named a figure left out; the installed app 4.21.1, a copy of it, updated itself to 4.22.0 (download, checksum, signature, exchange) and opened on the same brain; the new app refuses an update without a checksum before any download. Built Windows app: on GitHub's Windows runner `check-built-app` found nothing missing or changed, and every module, a PDF and the phone copy's thread worked; install, bundled git, uninstall and the in-app update from this build to a rebuilt 4.21.2 were green; the phone set-up and a PDF by hand were not run there. **KNOWN AND UNFIXED / NOT TESTED.** Update every computer: one still on v4.21.1 that presses Combine asks its model and can drop a fact (read, not run), and one that presses Update puts the old phone server back (ran). **M1 is smaller, not closed: a stranger who knows the server's address can use up the day's 30 sign-ins, and no new app can sign in until the owner shows a new code**; signed-in apps go on, nothing can be read. A password inside an added document now reaches the person's GitHub with its full text (said in the guide; contents are not checked). Money: a plan much larger than estimated (1.8 to 4.3 times the upper price) and a one-call source that falls to batches (21 to 36 times) stand outside the price shown, as before; a thinking model passes an answer's range about once in 20; costs recorded before v4.22.0 on thinking Gemini models stay too low; a one-call ingest answered in plain prose ends in a raw error after the paid call. PDF: a table drawn column by column still reads as lists, form fields are not read, right-to-left files printed by macOS come out with wrong letters (36 of 120 paragraphs, the file's own fault), narrow justified columns can still tear a figure. Look-up: it finds words and figures, not meaning; a sentence over 260 characters can be cut before its figure. `source_check` does not see a lost sign, a changed unit or a wrong period. An MCP server restarted in the middle of a session replaces the kept previous handoff. Documents, briefs and handoffs still reach an agent with links and pipes rewritten for safety. Facts that earlier Combines dropped do not come back by themselves. Kept copies are said once and listed nowhere. Four minor points of the security audit stay open and come next. The reason of a failed phone copy is in no log. A slow Map is never lowered on a 30 Hz screen; overlapping readings can leave Home on an older answer until the next press. The apps are not signed with an Apple or Windows certificate; their menus are English on every computer. Carried over: M7 (the local Backup repository grows with each phone copy, not measured), M11, M14 (Windows by hand); the phone server's CPU on Cloudflare (a large brain may answer Error 1102; Workers Paid is the remedy); `instructions-all`, `fix-all` and `remove` on the action-row allow-list; `test-team-merge` §3 failed once in v4.21.0, cause not found; the Fable minors R-M1 to R-M5, N-M2, N-M4, N-M5; the commit request's Rm1 to Rm8 and Rm3's hook; the rest of P15 (a never-opened Claude app is not in Setup's Agents list; dead code in `connect-chat.js`, `connect-chat-model.js`, `harness-pick.js`). Only read, or not tested: Windows by hand, a real GitHub refusal, the new phone server on a real Cloudflare account, a real M1 (its slowness was simulated), three computers, a full disk, a real screen reader, a knowledge folder chosen while Setup is open; no real model was asked by **Write them**; the cause of the rail's flicker during a backup on the owner's MacBook (four causes found and fixed, his own not proven); the phone pictures in the guide show the old steps. Seen at the gates: while a very quick backup is drawn, its line can still say "Sending" for a moment when the phone's box already says "same as GitHub"; in the wizard for a Shared Brain there is no way back from the older kind of token but closing it. In the update test the last act, macOS reopening the app, was done by the test, not by macOS. **Owner re-uploads:** both skill zips (stamp 4.22.0) and ALL eight `llm-docs/curator-*.md` files to Lumina. **VERIFICATION:** GitHub rehearsal v4.22.0-wintest.1 on 0957a7e1 (before this row was written): Windows installer build with `check-built-app`, Windows in-app update rehearsal, Windows one-line install, Windows installer tests, desktop build gate and dependency audit green; Linux offline 627 of 627. The Mac disk images are not built for a rehearsal tag, so their `check-built-app` step runs first at the release. `release.js 4.22.0 --dry-run` on b4aa0453, in a throwaway clone: 626 of 627, the one red `test-changelog-completeness` (the version order release.js's bump closes), every check before the tests green (222 commits ahead of origin/main, 0 behind). After `npm version 4.22.0` in that clone: `test-cloud-worker` 185/0, `test-desktop-packaging` 293/0, `test-desktop-version-identity` and `test-changelog-completeness` green. |

- **Version:** 4.22.0
