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
- Settings is one object page with THREE tabs (General · AI model & keys · Trash; the knowledge folder is in Setup › Start only, v4.24.0), no sidebar (`noSidebar: true`), preferences only: no Agents tab, no Show Setup, no second Pro switch or theme, no GitHub token (Setup › GitHub access). ONE tab bar everywhere (`shared/tabs.js`, each tab with its state). What an agent harness needs is ONE chapter (user-guide §5b); every other doc points to it. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- One control per action per screen, mechanically (v4.17.0, A25): `test-one-control-per-action` (G1 two controls or doors for one action, G2 one control type per label, G7 one medium primary) renders the real views in Simple and Pro; `test-kit-adoption` (G3) is a ratchet over hand-written buttons, inline styles and private row classes; allow-lists only shrink. → [full](docs/dev/decisions-app.md#product-shape-and-ui)
- The boot guard lives in `index.html`, not `app.js`.
- **One answer to "in step?" and to "can it continue?" (v4.19.0):** `shared/arrivals.js` never says "kept in step" without an arrival; another person's time is "as of their last update". A read of a project here proves **Can continue** like a save; **Ready to start** replaces "Not here yet". A name never stands alone (`test-names-introduced.js`). → [full](docs/dev/decisions-app.md#v4190-team-screens-the-widget-one-answer-for-in-step-ready-to-start)
- **The widget is three answers (needs you, who is working where, last heard from), one reading (`glance.js`), one level, off by default, no timer, file watch or request of its own** (v4.19.0). It reads and never writes. → [full](docs/dev/decisions-app.md#v4190-team-screens-the-widget-one-answer-for-in-step-ready-to-start)
- **Something changed here (v4.22.0):** a successful write tells `curator:changed` once (`shared/changed.js`); Setup, Home and the rail read again; a new writing route is listed in it or in `test-changed.js`. A thing on screen moves only while the server says its step runs (`live-steps.js`); "backed up" is said before the phone's copy starts.
- **Two levels (v4.23.0, Pro restored v4.24.0):** ONE Pro switch (`uiDetail`, this computer only). Off is calm: what needs the person, a box to ask, carry on. On is live pictures one can press: Home, All projects (Agents' brain), a project's three tabs, in Ask the model and thoughts, in Settings the exact model name; only those read the switch. A need, warning, cost, refusal, confirm or outcome is never behind the switch or a chevron (`test-pro-guard.js`, `test-default-ceiling.js`); Simple keeps a project on one page. "Remove complexity" means a calmer Simple, never fewer pictures in Pro. → [full](docs/dev/decisions-app.md#v4240-pro-has-the-pictures-back-and-the-app-is-ready-for-everybody)
- **Nothing visible goes without the owner's yes to that very thing** (shown: what is lost, in Simple and in Pro); a large deletion needs a loss check, row by row, before it merges; a changed screen is looked at on a copy of real data. → [full](docs/dev/decisions-app.md#v4240-pro-has-the-pictures-back-and-the-app-is-ready-for-everybody)
- **Live (v4.24.0):** ONE motion (`shared/live-steps.js`, `tokens/motion.css`; still when nothing happens) and ONE look for change (`shared/live-marks.js`: news within 5 s, the rest at most every 30 s, only while a live picture is visible, never in Simple). A list of agents a person reads has one row per agent and computer (`shared/agent-rows.js`), never per save name. → [full](docs/dev/decisions-app.md#v4240-pro-has-the-pictures-back-and-the-app-is-ready-for-everybody)
- **Continue… types, the person sends (v4.24.0):** The Curator never starts an agent; links come from one closed table (`agent-links.js`), no request names one; opening ships OFF (`OPEN_WITH_WORDS`), Copy always. → [full](docs/dev/decisions-app.md#v4240-pro-has-the-pictures-back-and-the-app-is-ready-for-everybody)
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
- **Signing is ready and off (v4.24.0):** `desktop/signing/plan.mjs` names the secrets; none = the unsigned build, some = the release stops, all = signed. The app ID never changes; the bundled git is never re-signed. → [full](docs/dev/decisions-app.md#app-lifecycle-install-and-update)

### Models, keys and money → [decisions-app.md#models-keys-and-money](docs/dev/decisions-app.md#models-keys-and-money)
- API keys are UI-first: `.curator-config.json` beats `.env`.
- One LLM chokepoint, `generateText()`; the build model is chosen explicitly (last-saved-wins retired, `ACTIVE_PROVIDER_DERIVED`); fallback chains escalate FORWARD in time, every rung is priced and none is dearer (a developer's `LLM_MODEL` excepted).
- `getProviderInfo` falls through to whichever provider has a key — never infer the provider from a label; assert the resolved one.
- A TIERED price (`claude-haiku-5-5`) is charged per call by `priceUsageUsd` and estimated by `estimateCallRates` — never read a flat `getModelPrice` into a cost; Anthropic offers the current generation + the one before; a retired pick moves FORWARD (`RETIRED_MODELS`) only when that costs the same or less.
- **ONE list of models, `GET /api/models` (v4.24.0):** Settings, Ask and Add draw it; a dearer model is never used without a press; the price shown is the ceiling sent to OpenRouter, and a raised price waits for one; a quality word stands only for the tested version (`model-results.json`). → [full](docs/dev/decisions-app.md#models-keys-and-money)

### Security, credentials and paths → [decisions-app.md#security-credentials-and-user-data-paths](docs/dev/decisions-app.md#security-credentials-and-user-data-paths)
- The server binds 127.0.0.1 only, with a cross-origin guard on mutating requests and a Host-header guard on all; no page may frame it (`frame-ancestors 'none'`, v4.24.0).
- Credential files are written 0600 (from the first byte) and atomically; any new secret file joins the startup sweep. An AI key that only stands in the shell is not used (`shell-keys.js`; `CURATOR_USE_SHELL_KEYS=1` is the yes).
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
- **Phone & web (v4.21.0) is a second, READ-ONLY MCP server** on the person's OWN Cloudflare account (`cloud/`): 13 read tools whose words are copied from `mcp/tools/index.js` at build (`build-cloud.mjs`; `CLOUD_TOOLS` + `NEVER_IN_CLOUD` name every local tool once), answered from the index `cloud-index.js` builds and `cloud-publish.js` pushes to the hidden branch `curator-cloud` as a job beside the backup, only when it is on (off: Backup byte-identical to v4.20.0); sign-in by a pairing code; the Cloudflare token is kept (0600, this computer) only with the person's yes, and an update is a press, never by itself (v4.24.0); the local MCP has no new tool. → [full](docs/dev/decisions-agents.md#v4210-phone--web-a-second-mcp-server-that-only-reads)

### The memory layer → [decisions-agents.md#memory-layer-working-state](docs/dev/decisions-agents.md#memory-layer-working-state)
- State SUPERSEDES, knowledge ACCUMULATES: `state/` never goes through `writePage`.
- The `<machine>` path segment is load-bearing for sync safety; one writer per FILE, with matching provenance. The app never writes tiers 2–3; the brief (tier 1), curator-owned documents (tier 0), `readFirst` and `knowledgeDomains` are the app's legitimate writes.
- Saves are complete, overwrite, and are trimmed-and-disclosed rather than refused. A hook never composes a handoff.
- **Every handoff is also kept in full, for a person only (v4.24.1):** one append per save into `handoffs/<day>_<agent>_<computer>.md` (`handoff-files.js`), never failing the save; the app deletes nothing there; a text a person deleted comes back from nowhere (`settleHandoffs`, no look into Backup's history after `kept: true`); no agent, phone, team or fast lane gets it. → [full](docs/dev/decisions-agents.md#memory-layer-working-state)
- A GitHub read token is read from a FILE the caller names, never from a request body; freshness is never compared over the network on a read.

---

## Ship discipline

- The app is in production and `main` auto-updates real machines: every offline suite green before every commit, and technical + user docs change in the same release as the behaviour.
- The repo is PUBLIC: no credentials, no personal data, no internal working documents (the `.githooks/` pre-commit refuses them), no absolute home paths.
- Releases go through `scripts/release.js` (see [CONTRIBUTING.md](CONTRIBUTING.md)): land the work on `main`, write the release's FULL row at the top of the table below, leave the `- **Version:**` line alone, then `node scripts/release.js X.Y.Z --dry-run` and `--yes`.

---

## Git History of Major Fixes

**This table is this project's memory.** The **1 newest release** is below in full. Every earlier release — **296 rows**, back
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
| `v4.24.1` | **"Every map, every handoff": the Map is one press from every brain, and older handoffs can be read day by day.** **Why.** After v4.24.0 the owner missed the Map button, saw the menu bar dot lit all the time, and could count older handoffs but not read them. Exactly nine points, nothing beside them. **What.** (1) **Show the map / Hide the map** is back at the head of every conversation in Ask and keeps its place before, during and after an answer; Save comes in beside it. (2) **The dot** on the menu bar or tray icon lights only for what waits for you now: an agent asks or is blocked, a task waits for your merge, a person asks you, a backup failed or its token is refused, a password is in the backup, changes not backed up for 3 days (`waits-for-you.js`, one list by kind); the tooltip says which. (3) **Not used in this project**: an agent leaves one project's lists, pictures and needs on all your computers, **Use it again** brings it back; no save is ever refused, and it cannot be put away while it plans or has an open task (`project.json notUsedHarnesses`, merged entry by entry). (4) **Setup › Start › API key** leads straight to your keys, **Back to Setup** returns. (5) **Map** opens the whole map of a domain, a Shared Brain, or the domain in Home's ask box (Pro: at the top); nothing of it loads before the press. (6) **The Map's menus and buttons** have the app's design, each thing said once (the owner's choice between two pictures): −, +, Undo and full screen are signs with their word on pointing, and broken ones work (Custom without a mix; L, V, S and undo while Layers is open; panels over each other). (7) **All handoffs** (was Every save): one project day by day, with a search. Older texts come from Backup's history on this computer where it still has them; from now on **every handoff is kept in full**, one readable file per day, agent and computer in the project's folder `handoffs` (`handoff-files.js`, spec §6c). The switch is Settings › General, on at the start; you delete in Finder or Explorer, never in the app; no agent, phone, team or fast lane gets these files. (8) **Settings › General** has two sliders as its sign, no longer a sun. (9) **The week on Pro's Home speaks**: a bar says when, who, where and the headlines and opens its handoffs; letters where the work changed hands; marks for merged and blocked, only from recorded tasks; the project's next step; the telling headlines of a day. **Proven.** Two readers who had not built it audited the kept handoffs: 0 blockers, 3 important, all repaired or named here; the second also read the repairs and the Windows repair, where one more important fault was found and repaired. 60 random histories of two computers, 165 saves landing inside a backup, Backup killed in the middle of a merge: no save lost, none twice, 59 whole, one with the old fault named below. The four suites of the kept handoffs now run on GitHub's Windows too (green on 211cb1a3); there they found two ways to lose a save, both repaired: Backup waiting for an open day file, and the knowledge folder on another disk than the app's data. Backup takes 657 ms without day files, 668 ms with 365. The app's pages walked button by button and picture by picture beside v4.24.0 (b108ddcb, a copy of real data, Simple and Pro; what was left out stands below): no button and no picture lost; two small things it found (a handoff's size missing when opened from a project, day numbers left out in Month near 900 px) are repaired. "Which agent can continue" may have 11 controls (10 before), because of the menu of point 3. **LAST RUN** (cc528803; after it only texts and repairs of tests: the two-computer suite of the kept handoffs also got a longer time limit, 2 minutes stopped it on a Mac): offline 654 of 654 on GitHub's Linux; e2e on this Mac: home 73, home-pictures 41, work 111, page-size 16, handoff-days 44, handoff-keep 19, settings 61, setup 126, setup-wide 141, map-doors 31, map-menus 132, ask-split 201, chat 137, projects 93, all-projects 25, not-used 13, backup-two 18, navigation 64 (its G3, red in v4.24.0, is green: 44 ms against 50): 0 failed. Three suites were repaired, not the app: a page-size limit that counted today's handoffs, so it changed with the hour (now 44 without them); a link pressed without scrolling to it; the Mac's words expected on Linux. Pro's Home on a copy of the owner's real data, Week and Month, at 1440 with and without Setup beside it and at 900 px: every bar can be pressed, no letters on each other, every day has its number. Resource gate, an idle hour each: no window 1.6 of 10 s CPU; fast lane 8.6 of 15 s, git 35 of 60; Home 18.6 of 22 s, git 30 of 30, page load 40 of 46 git; Setup 42.0 of 45 s, git 30 of 150; Pro's three live pages beside an agent 62.7 of 85 s; memory 65 to 104 of 110 MB; drawing 0.0 to 0.8 % against 1.0. One of 16 page loads, measured beside other programs, started 49 git processes instead of 40; eight page loads of each version, one after the other, started the same 40 commands as v4.24.0, so the limit stays; why it was 49 once is read (two readings that usually come a little later), not proven. Run at low priority beside other work Home read 22.2 and Setup 50.7 s, as v4.24.0 did. Built Mac app, both chips: 679 files, all there and unchanged; on the Apple chip, with real pointer presses on data of its own: first launch 8, backup, a real PDF and Ask 20, the daily steps with the new parts 38, a copy of the installed 4.24.0 updated itself and kept every file 10, an update without a checksum refused 5: 0 failed. **UPDATE ALL YOUR COMPUTERS SOON AFTER EACH OTHER.** While one is still on v4.24.0 and joins the changes, its own merge can bring back a day file deleted there or a word blacked out there, and miss in the day file a handoff saved there in that moment (it stands as the latest one until two later saves); it can also lose one of two computers' **Not used in this project** choices. With this version on both, the same scenes are right. **KNOWN AND UNFIXED / NOT TESTED.** Windows, four small things: on a disk without links (an exFAT stick) a save made during a backup's merge can be missing from its day file; Backup stops with git's raw words while another program holds a day file open, and the next one puts it right; a day file marked read-only is not added to and the note names the wrong reason; a browser install whose git does not allow long paths refuses the whole Backup when a day file's path is over 260 characters (the installed app allows them). **Back to Setup** does nothing visible in a wide window, where Setup already stands beside it. A domain in the list at the left has no Map in a menu, because that list has no menu; the button is at the domain's head. An older handoff without a text shows its time and "Read the next one", no longer the headline of the one that replaced it. A day deleted here can come back when the project was renamed on the other computer and more than half of that file is gone there. A blacked-out text outlives the deletion of its file on the other computer (decided: a change is never dropped). What a backup once sent stays in GitHub's history, so a key must be changed at its provider. Words before the first save of a day file, changed on both computers: the longer stay, unsaid. A day file saved as UTF-16 reads as empty. After a domain is renamed, texts from before are not found in Backup's history. A project called `handoffs`, made by an older version, takes the day files of the domain's own project along to the Trash (restorable). A lost line of the save history hides its handoff in the day view. A save that lands while a backup moves its renamed project is refused, and the agent is told. After a restart a password in the backup is known only from the next backup on. In Ask the Save menu says the price twice. At 375 px the Map's place and legend are cut, and in the light theme the legend says "white ring" of a dark one (both as in v4.24.0). Not tried: Windows by hand (Explorer's window, OneDrive, Word, an antivirus), FAT32 and network folders, a git without `AUTO_MERGE`, a power cut, three computers, a real screen reader, a real slow computer, a real fast lane between two computers for "not here yet"; **Show in Finder** in the built app, the Intel app started, the light theme on real data; the comparison did not walk an empty domain, a project with a plan, or anything after b108ddcb (nor Health of two more domains, a Shared Brain's copy among them). The full press run (press-everything) was left out: the comparison walked and pressed the pages in both versions instead, and a second walk in the cloud, on invented data, did it again. Open from v4.24.0, not checked again: no Apple or Windows certificate, Continue…'s links never tried by hand (Copy only). **Owner's steps.** Update every computer on the same day, then quit every agent app once and open it again (one left open saves the old way; the project's page names it). Upload all `llm-docs/curator-*.md` files to Lumina. No skill changed, so the skill zips stay. Claude & ChatGPT: nothing to press (`cloud/` is byte for byte that of v4.24.0). **VERIFICATION:** GitHub rehearsal v4.24.1-wintest.1 on cc528803: all green, on Windows the build with `check-built-app`, the in-app update, the one-line install and the installer tests with the four suites of the kept handoffs (files 78, edges 36, routes 60, two computers 90) and locks and drives 32; Linux offline 654 of 654; desktop gate (no certificates) and dependency audit. `release.js 4.24.1 --dry-run` in a fresh clone: on a96ddd30 652 of 654, the two-computer suite stopped by its 2-minute limit; on 6a157d63, with the longer limit, 653 of 654 (that suite took 300 s), the one red `test-changelog-completeness` (the version order that the release itself closes), every check before the tests green. After `npm version 4.24.1` in that clone: `test-cloud-worker` 185/0, `test-desktop-packaging` 294/0, `test-desktop-signing` 66/0, `test-desktop-version-identity` 125/0, `test-changelog-completeness` 31/0, `test-release-preconditions` 369/0. The live suites and the Mac disk images run first at the release. |

- **Version:** 4.24.1
