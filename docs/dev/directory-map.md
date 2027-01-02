# Directory map (full)

> Moved out of the auto-loaded `CLAUDE.md` on 2026-09-23 **verbatim** — each bullet, table and code block below is the text `CLAUDE.md` carried, copied by line range; only root-relative link targets were rebased by `../../` because this file lives two folders down. Nothing was reworded or shortened. `CLAUDE.md` keeps a one-line rule per bullet that points here.

`CLAUDE.md` carries a condensed map; this is the annotated one.

## Directory Structure

```
install.sh          — the macOS one-command installer (curl | bash); builds the Dock .app
install.ps1         — the WINDOWS one-line installer (v3.87.0): `irm .../install.ps1 | iex`. Downloads a
                      pinned, SHA256-verified Node LTS and MinGit into a private per-user runtime
                      (%LOCALAPPDATA%\TheCurator\runtime\), clones or fast-forwards the checkout at
                      %USERPROFILE%\the-curator, runs npm, makes the two shortcuts, starts the app.
                      Re-running it is repair + update and never touches domains\, .env or
                      .curator-config.json. Parameters: -Branch (default main), -NoStart, -InstallDir (CI)
scripts/windows/    — what the Windows shortcuts run (in the repo, so an update refreshes them):
                      start-curator.ps1 (start hidden + open the browser), stop-curator.ps1 (stop the
                      server by command line), curator-common.ps1 (shared helpers),
                      assets/curator-start.ico + curator-stop.ico (multi-size), make-icons.py (dev-time
                      only, Pillow)
bin/
  curator.js      — `my-curator`, the neutral command (v3.63.0). argv → a subcommand module; works
                    with the app NOT running, no network, no credential. ONE bin name, namespaced —
                    `curator` is Elastic's elasticsearch-curator (~57k dl/week, /usr/bin/curator on
                    Debian) and is NEVER linked, only offered as an opt-in alias that refuses when
                    shadowed.
src/
  cli/            — the subcommands (v3.63.0). A SECOND LOCAL CLIENT of the store, never an Express
                    caller: no route calls it and src/routes/** imports neither bin/ nor this dir.
    resolve.js    — argv, output discipline, exit codes (0 fine · 1 the STORE refused · 2 usage, an
                    ambiguous project, or the stop hook's deliberate block), and the ONE project
                    resolver: --project → .curator-project in cwd or any parent → the configured
                    default domain's own project → refuse with candidates. SHORT_FLAGS (v3.64.0):
                    exactly `-f`→`--file`, `-h`→`--help`, nothing else — before this a bare `-f`
                    fell through to the positionals and `my-curator save -f <file>` HUNG on stdin
    context.js    — `my-curator context`: getProjectContext() to stdout; --json is the envelope
                    verbatim; --for-hook is that harness's session-start envelope
    save.js       — `my-curator save`: a COMPLETE handoff as JSON on stdin (no markdown parser
                    exists on the read side, so a second grammar is refused)
    hook.js       — `my-curator hook`: the capture POLICY and HARNESS_HOOKS, the per-harness
                    envelopes. An unknown --harness emits NOTHING and exits 0
    install-hooks.js— hook CONFIG only, idempotent, merges and preserves foreign entries; NEVER an
                    instruction file (--print-instructions prints instead); refuses an unparseable
                    file
    doctor.js     — prints, writes nothing, exits 0 ALWAYS; derives its harness list and hook
                    state from `harness-adapters.js` rather than a second table (v3.63.0, restated
                    v3.64.0 when it also gained the BRIDGE PROCESSES section)
  brain/
    ingest.js     — main ingest pipeline (single-pass + multi-phase for large docs)
    files.js      — all filesystem logic: writePage (returns change records v2.5.0+), mergeWikiPage, syncSummaryEntities, injectSummaryBacklinks;
                    v3.84.0: tidySummaryLinkSections / summaryTidyGuard (summary link sections filed by folder), dedupRewrittenBullets (Health rewriters)
    pdf-text.js   — v4.22.0: the one PDF reader (ingest, its gate, get_raw_source): cells kept apart, pages without text named
    source-text.js— v4.22.0: the full text of a source, <domain>/sources/<slug>.<8 hex>.txt (synced); also Wiki health's "keep it for older sources"
    source-check.js— v4.22.0: which figures, dates and identifiers of a text stand on none of the pages
    detail-lookup.js— v4.22.0: re-exports shared/detail-lookup.js and adds the kept texts
    chat-tokens.js— v4.22.0: the words Ask's page scorer and ingest's two prompt caps compare (never Team's brain's tokenizer)
    compile.js    — conversation compilation (v2.5.0): turns a chat thread into wiki pages via the same writePage pipeline
    llm.js        — LLM abstraction (Gemini or Claude, auto-detected via config.js)
    chat.js       — multi-turn chat against the wiki
    chat-plan.js  — Ask's step 1 (v4.14.0, plan-then-read): planner prompt, the cards it reads, the fair-share fit (fitPlanned)
    chat-cards.js — the compact card of every page the planner sees (id by path order, kind, title, date)
    chat-date-select.js — "latest N" and "in month M" questions: the code picks the dated pages (dateAskOf, looseDateAskOf)
    chat-differs.js — values that differ between the pages a planned answer reads (flagged for the answer, not decided by it)
    chat-recency.js — pageDate (the one date rule: published:, else the day added) and the dated summaries
    chat-pinned.js — the selection ask's pinned pages (CN-24), through the same budget loop as retrieval
    published-date.js — a source's OWN publication date, read deterministically at ingest (statedDateInSource); never the model's
    published-fill.js — Wiki health's Add publication dates: the per-domain plan (preview basis) and the one-undo write
    ingest-recent.js — "Added recently" for the Add tab (2026-12-02): log.md's ingest entries, newest first, enriched by the single-file activity record and batch items; read-only
    recent-new-pages.js — which pages recent ingests created (per domain, in the user-data dir, outside domains/); only orders the duplicate scan
    sync.js       — GitHub sync (git --git-dir / --work-tree). v4.1.2: argv-only git() (a string is refused);
                    the synced folder recorded as `curator.workTree` in the sync repo's git config
    atomic-write.js — writeFileAtomic / writeFileAtomicSync (0600 option); v4.1.2: on win32 the rename
                    retries EPERM/EACCES/EBUSY, at most 7 attempts (~2.75 s); one rename elsewhere
    setup-skill-zip.js — v4.1.2: builds a skill's zip in-process, on every platform since v4.20.0
    reserved-names.js — page names Windows keeps for devices (con, nul, com1…): `writePage` and synthesis never create one; an existing page is left alone
    sync-deletions.js — v4.2.1 the Sync deletion guard's pure half: the threshold (more than 5 files, a whole domain, or ≥3 files over 10%), the confirm token, the words; no git, no file system
    sync-safety.js — what Sync must not send: secret-shaped names, nested repositories, plugin settings holding a key; no git, no network
    sharedbrain-estimate.js — v4.7.0 (P5-D9): a TYPICAL price for a Shared Brain push (pending pages × one delta call, low/high per-page usage stated in its header, the low end measured on the demo workspace) and for one synthesis conflict call, each call priced through llm.js priceUsageUsd (calls: 1, tier-aware); read-only and local, behind GET /api/sharedbrain/estimate?pages=N
    duplicate-checks.js — what "Find duplicate pages" remembers (per domain, in the user-data dir, outside domains/) and the spelling-variant test that gates batch merge
    health.js     — wiki health scanner + auto-fix (broken links, orphans, folder-prefix, cross-folder dedup, hyphen variants, missing backlinks);
                    v3.83.0: the `indexDrift` check (report-only) + planIndexRebuild/applyIndexRebuild (the previewed index.md rebuild);
                    v3.84.0: the `summaryLinkSections` check + safe fix
    wiki-index.js — index.md logic (v3.83.0), PURE parse/coverage/rebuild functions + an fs wrapper: ensurePagesInIndex (called after every
                    ingest, compile and MCP compile_to_wiki write), parseIndex, indexCoverage, rebuildIndexText, deriveDescription.
                    On the MCP child's import graph: never writes to stdout
    config.js     — persistent config (.curator-config.json): getApiKeys, setApiKeys, getEffectiveKey, getDomainsDir;
                    setCodeToken/clearCodeToken/getCodeTokenOwners (v4.20.0) — one read-only GitHub token per owner
                    (`githubReadTokens`); clearGithubReadToken removes the one token of v4.19.0. v4.1.2: EVERY write refuses (`config_unreadable`) over a damaged
                    file at the one writer (`writeRaw`); keeps a 0600 copy `<file>.unreadable-<sha12>`;
                    inspectSettingsFile / setAsideDamagedConfig (helpers shared with sharedbrain-config.js)
    setup-readings.js— Projects round 3 (P7-12): a project's LAST-KNOWN setup reading kept on THIS computer
                    (`<user data>/.setup-readings/<sha256(domain\nproject)[0:32]>.json`, 0600, atomic, outside
                    `domains/`, never synced; every `diff` — the owner's file text — stripped; a reading older
                    than 30 days is not served). Written by GET /api/setup/projects/:d/:p when the result CHANGED
                    (v4.19.0; the time of an unchanged one in `<name>.at`), read by its `/last` twin.
    working-state.js— the memory layer STORE (v3.17.0; tier 0 `foundations/` v3.59.0): four tiers under domains/<project>/state/ —
                    project.md (standing brief, human-authored), <scope>/<machine>/current.md
                    (OVERWRITTEN each save), journal.jsonl (append-only). Deliberately NOT routed
                    through writePage: the wiki ACCUMULATES, state must SUPERSEDE.
    diagnostics.js— self-diagnostics (v3.0.1-beta.23): runQuickDiagnostics (free local checks) + runLiveApiCheck (opt-in LLM ping)
    idle-caches.js— v4.20.0: the wiki-sized caches register here and are cleared after 15 minutes unused (one unref'd timer each); idleCacheSizes() for /api/diagnostics/memory
    mcp-clients.js— clientInfo.name → a canonical harness id (v3.63.0). PURE DATA, imports NOTHING
                    (it is on the MCP child's import graph). MANY-to-one, allow-listed, read from
                    BOTH protocol eras; a miss is `other` and the caller's string never reaches disk
    harness-adapters.js— the per-harness table (v3.63.0): 14 entries, each fact carrying `source` +
                    `verified`, `hooks.state` in FOUR words (verified · unverified · present-useless
                    · none), `measured: null` on EVERY row. Pure data + pure functions, no Node
                    builtin, so a view can import it exactly as agent-instructions.js does
    mcp-install.js— v3.85.0: the ONE writer of another tool's MCP config. Pure planner + executor with
                    injected IO; adds / updates / removes ONLY the `my-curator` key, in a verified user-level
                    file (adapter `installer: 'file'`: Claude Desktop, Cursor, Antigravity), macOS only.
                    Backup of the original bytes first, structural check, compare-and-swap on the file's
                    sha256, single-use plan tokens, a manifest at `<user data>/.mcp-installs.json`.
                    Fails closed (no home) under CURATOR_TEST_USER_DATA_DIR unless CURATOR_TEST_INSTALL_HOME
    harness-detect.js— v3.85.0: which tools are on this Mac (app bundle, CLI on the login-shell PATH,
                    or a config file) and which are running (one `ps` over a fixed argv). Read-only
                    v4.11: `detectSurfaces()` — where each harness runs, found on this Mac (app
                    bundle, command, VS Code extension FOLDER NAME), for Pro's "found here"
    win-folder-dialog.js— v3.87.1: Windows' own folder dialog for pick-folder / pick-path —
                    absolute powershell.exe, -STA, a constant -EncodedCommand script, a TopMost owner,
                    UTF-8 base64 answer, 10-minute timeout. Never throws
    knowledge-folder-path.js— v3.87.1: validates a TYPED knowledge-folder path for
                    POST /api/config/domains-path (absolute, exists, folder, readable, not app code)
    folder-access.js— the Windows app (2026-11-20): Windows' rules for a folder a person picks,
                    types or creates (device paths, drive roots, reserved names, MAX_PATH, the app's
                    program folder, Controlled folder access, OneDrive, unreachable shares), each a
                    sentence + code (FOLDER_ACCESS_MESSAGES). Pure; null off win32
    github-read-client.js— READ-ONLY GitHub plumbing (v3.63.0), EXTRACTED from
                    sharedbrain-github-adapter.js so there is one implementation; GET only, the
                    token read from a FILE and never logged. MIT by ENTERPRISE-FILES.txt's own rule
                    (it is not on that list) — the maintainer's call to change
    mcp-usage.js  — the content-free usage log (v3.60.0; sid/project/client + the session line in
                    v3.63.0, moved to server.oninitialized in v3.64.0 so a bridge that never
                    receives a tool call still writes one). Aggregation lives in
                    `scripts/measure-harness.js`, not here — it parses the log on its own
    context-framing.js— the MCP's injection-defence framing (v3.64.0): 15 bindings moved
                    byte-identical out of `mcp/tools/working-state.js` — CAVEAT_BODY, the BRIEF_*
                    constants, briefAuthorityNote, FOUNDATIONS_ARE_DATA and the rest. ZERO imports
                    of its own; imported by `mcp/tools/working-state.js` (which still owns
                    `classifyBriefAuthority`, since that calls `isDomainReadonly`) AND by
                    `src/brain/chat.js`, which is how Chat's project-context prompt and the MCP
                    bootstrap render the same caveats byte-for-byte
    mcp-bridge-status.js— read-only stale-bridge detection (v3.64.0): lists processes via
                    `execFile('ps', …)` (no shell) whose command line names this install's own
                    `mcp/server.js`, and calls one STALE when its start time predates the newer of
                    `mcp/server.js`'s and `package.json`'s mtime. `checked: false` on any refusal
                    (non-macOS, `ps` missing) — never rendered as a clean bill
  routes/
    ingest.js     — POST /api/ingest (SSE streaming); GET /activity; GET /recent (Added recently, read-only)
    compile.js    — POST /api/compile/conversation (SSE streaming, v2.5.0)
    domains.js    — domain CRUD
    chat.js       — chat endpoints
                    POST /api/chat/:domain/plan (free "what fits" for a selection ask), PUT /api/chat/:domain/:id/views (Keep your research)
    published-dates.js — /api/published-dates/preview and /fix (Wiki health's "Add publication dates")
    constellation.js — /api/constellation/* (read-only map routes; see the map section below)
    wiki.js       — GET /api/wiki/:domain
    health.js     — GET /api/health/:domain, POST /api/health/:domain/fix[-all]; POST …/index/plan + …/index/apply (the index.md rebuild, v3.83.0)
    sync.js       — sync endpoints
    config.js     — Settings/config endpoints (API keys, updates, domains path: refused `sync-connected`
                    while Sync is connected, v4.1.2); GET /api/config/settings-files + POST …/set-aside
                    (v4.1.2, a damaged settings file)
    github-access.js — /api/github-access (v4.20.0): the rows of Setup › GitHub access; check, save, remove.
                    A token arrives in a body here and never leaves the server again
    memory.js     — GET /api/memory (one row per PROJECT), GET|POST /api/memory/:domain/projects
                    (`?as=project` v3.62.0 makes the LIST handler decline so the detail route can
                    answer about a project literally called `projects`; an unrecognised value is a
                    400, unlike `?open=`, because `as` picks WHICH RESOURCE),
                    PATCH|DELETE …/projects/:project, GET /api/memory/:domain/:project (v3.48.0);
                    …/foundations/init, PUT|DELETE …/foundations/:slug, GET /api/memory/repo-scan
                    (v3.61.0; v3.65.0 — init also takes `remote`+`tokenSource` so a mirror can be
                    BORN REMOTE with no local checkout, and `repo-scan?source=remote` lists a
                    GitHub repo's candidates in two requests with zero blobs fetched); PATCH
                    …/foundations/:slug {readFirst} on EITHER ownership (v3.62.0 — manifest-only,
                    body is one field and a second key is a 400); POST …/foundations/source
                    {remote, tokenSource?, files?} (v3.65.1 — "Mirror from GitHub instead": re-points
                    an existing REPO-OWNED mirror at a repository, clearing `repo.root` and setting
                    `repo.remote` in the SAME write, preserving every `readFirst` flag by slug;
                    refuses a curator-owned project `ownership_mismatch` 409 — deliberately not the
                    shared table's `repo_owned` 400, which means the opposite thing here); PATCH
                    …/knowledge/domains
                    {knowledgeDomains} (v3.65.0 — FOUR segments, not three, because
                    `PATCH /:domain/projects/:project` already matches any three-segment PATCH
                    whose second segment is `projects`; writes `state/[<project>/]project.json`
                    ONLY — curator metadata about which wikis a project draws on, never tiers 2/3).
                    Writes TIER 1 (the
                    standing brief) AND CURATOR-OWNED TIER 0 (v3.61.0) ONLY — one ownership per
                    project enforced in the store, a repo-owned document's CONTENT never written
                    here, only mirrored; tiers 2/3 stay agent-only over MCP — a browser writer there
                    would be a SECOND writer (see the invariants below)
    mcp.js        — My Curator MCP endpoints (config, self-test, usage, exercise, reveal-config). `claude-config`
                    is the retired wizard's read-only snippet route, called by no screen since v3.85.0; its
                    `write-config` and `claude-full-config` were REMOVED in v4.1.2 (audit M7)
    mcp-install.js— v3.85.0: `GET /api/mcp/install/status`, `POST /plan`, `POST /apply` — the one-click
                    install of the my-curator entry (gate: same-origin `Origin` required, macOS only)
    diagnostics.js— GET /api/diagnostics/quick (free), POST /api/diagnostics/live (opt-in AI ping), GET /spawns, GET /memory (v4.20.0, content-free)
    (wiki.js, phase 3: GET /:domain/list?include=stats — per-page size, clock, links in/out from the
                    reader's cached link index; GET /:domain/files and /:domain/file — the Domain
                    page's read-only Files tab, src/brain/domain-files.js)
  public/         — vanilla JS frontend (no build step; Settings = four preference tabs with the System Check panel; the Setup panel does all setup)
    next/views/projects/ — phase 2 (2026-11-27): THE PROJECTS PAGE (rail word "Projects"; view id
                    still `memory`). model.js — pure, DOM-free: what the page SAYS (the closed harness
                    status mapping from setup-step.js harnessRowModel, the one status sentence, every
                    notice, the connect checklist, History/Agents/Computers rows, the Pro tiles,
                    "not logged"). page.js — DOM-free markup from kit parts only (object page, tabs,
                    rows, chips, notices, tables; EMBEDDED_FLOWS is the closed list of today's editors
                    it hosts). projects.css — layout only (`prj-*`). views/memory.js keeps the state,
                    requests and listeners and gathers them into the models (`prj*Model`).
                    Guards: scripts/test-projects-page.js; browser: scripts/e2e-projects.mjs.
                    v4.20.0 (F55): panel.js (who builds what: model and markup), timeline.js (its saves, the way of a
                    task), moments.js (a time in words), panel.css; guard scripts/test-panel.js.
                    Release 6.1 (phase 6): rebuilt on KIT v2 — the five bands (header, glance with
                    the relay / readiness grid / stack bar / steps rail, needs-you, tabs Now · Agent
                    harnesses · Starting kit, the folded Record band), "agent harness" everywhere;
                    model.js adds whoResumes, gridModel, harnessListRows,
                    instructionsRow, needsItems, noteSections; page.js adds the glances,
                    recordBody, matrixTable, harnessDrawerBody; History / Budget / Computers tabs
                    retired (RETIRED_TABS). Also scripts/test-agents-setup.js.
                    Projects ROUND 3 (P7-1..P7-15, 2026-12-02): rebuilt as a TABBED page — tabs Next
                    session · Agent harnesses · What they read (remembered ids now / agents / kit),
                    no page-level glance or needs-you band; needs-you has ONE home at the top of Next
                    session (bands.js needsHome); model.js has the ROUND 3 models, memory.js the
                    prjNowModel / prjAgentsModel / prjKitModel / prjReadBar, the harness, instructions,
                    note and history drawers, prjSidebarMark, prjLedger / prjCopy. Guards:
                    scripts/test-projects-round3.js (new) + the re-pinned test-projects-page,
                    test-kit-parts, test-page-language.
    next/views/domain/ — phase 3 (2026-11-28): THE DOMAIN PAGE on the kit (view id `domains`);
                    "Your brain" (2026-12-02, B-1 B-2 B-3 B-10 B-19 B-20): a tabbed page.
                    model.js — pure, DOM-free: the tabs (Add · Pages · Health in both modes; the
                    opening tab by state), the two DETAIL panels (Shared Brain, Projects), the
                    state line + health mark, the "Goes to" model, the Pages picture (holdsParts,
                    weekBuckets, sourcesLine), the page rows (pageRowModel) and Pro's table rows,
                    the Domain files rows, the project rows. page.js — DOM-free markup from kit
                    parts only (tabbedPage, tabs, rows with tags, filter chips, stackBar,
                    activityBars, table, notices, buttons, ⓘ); panelAttrs/asPanel mark each tab
                    panel, detailAttrs/detailBackRow each detail panel. health-model.js (B-4 … B-8)
                    — pure: the ring's page tally (healthTally), the one list's rows, Repair's
                    scope, the one primary. health-page.js — DOM-free: the ring card, the row,
                    the lanes (Pro: one table), the quiet rows. health.css — their layout (yh-*).
                    sidebar-foot.js — THE
                    HOOK for the foot of Your brain's sidebar (setYourBrainSidebarFoot({ render,
                    bind }); "Use your brain in AI apps": two rows, doors into Setup › Connect your AI agent).
                    domain.css — layout only (`dmp-*`). views/domains.js keeps the state, requests,
                    the column patch and the hosted Ingest / Shared Brain / Wiki health.
                    Guards: scripts/test-domain-page.js, scripts/test-your-brain-domain.js
                    ("Your brain": opening tab, Goes to, units, no hue, parity, detail panels,
                    the sidebar foot, the sourcesIn/source/activity payload), scripts/test-domain-files.js,
                    scripts/test-domain-behaviour.js (v4.4.0: the REAL renderMain in both modes —
                    never-hide, the Files list loading, focus, Add's typical run line); browser:
                    scripts/e2e-domain.mjs; the old suites' retired sections: test-helpers/domain-gone.js.
    next/views/chat/ — phase 4 (2026-11-28): CHAT on the kit (view id `chat`). model.js — pure,
                    DOM-free: the quiet line and every non-default Pro setting stated in it, the
                    typical answer price, the "What was read" rows, the budget sentence, Pro's head
                    sentence, the example question. page.js — DOM-free markup from kit parts only
                    (object page head, the answer foot line, the read table, the budget notice, the
                    Short · Balanced · Long segmented, the empty state). chat-page.css — layout only
                    (`chp-*`). views/chat.js keeps the state, requests, streaming and listeners;
                    views/chat-list.js the conversation pane (Pro: count, "From" filter, Select).
                    Guards: scripts/test-chat-page.js; browser: scripts/e2e-chat.mjs (model stub:
                    scripts/test-helpers/chat-model-stub.mjs); retired markup:
                    test-helpers/chat-gone.js; sandbox collaborators: test-helpers/chat-thread-deps.js.
    next/views/settings/ — phase 5 release 1 (v4.6.0, CONTRACT-settings-v460): SETTINGS on the
                    kit (view id `settings`). model.js — pure, DOM-free: the five tabs (ids are the old
                    section ids), SECTION_ALIASES (every door, old and new, → a tab and an element),
                    the ONE status sentence, the quiet lines and the non-default spending limits in
                    words, the folder and GitHub-token sentences, the System check chip kinds,
                    simpleWarnWords (an agent warning in the Simple words). page.js — DOM-free markup
                    from kit parts only (the object-page header with Show setup guide and the tab strip,
                    the tab panel and its How this works, the quiet line, Simple's provider and agent
                    kit Rows, Chat's row, Pro's figure strip and System check table). views/settings.js
                    keeps the state, requests and listeners and HOSTS today's blocks inside the tabs
                    (renderGeneralTab / renderAiTab / renderFolderTab / renderAgentsTab compose them per
                    mode); views/settings.css's `stg-*` rules are layout only. Guards:
                    scripts/test-settings-page.js; scripts/test-settings-behaviour.js imports the REAL
                    views/settings.js in Node (test-helpers/settings-harness.mjs stands in for app.js,
                    memory.js, the Setup panel (views/setup/*); test-helpers/settings-world.mjs mounts it over
                    test-helpers/settings-fixtures.json); scripts/test-settings-doors.js runs every
                    door other views open into Settings; browser: scripts/e2e-settings.mjs. The view
                    registers `noSidebar: true` (app.js mountView → `data-no-sidebar`, shell.css).
    next/shared/detail-lookup.js — v4.22.0: the ONE look-up of a figure, date, name or identifier (pure; browser and server)
    next/shared/reader-line.js — v4.22.0: a cited source opens the reader at the line
    next/shared/source-types.js — v4.22.0: the file types that can be added, and what to do with another
    next/views/domain/source-texts.js — v4.22.0: the drawer that keeps the full text of older sources
    next/shared/empty-ask.js — v4.23.0: Ask pressed with nothing typed (Home and Ask): nothing is sent, the box takes the focus and says what it waits for
    next/shared/answer-price.js — v4.6.0: answerCostUsd(entry, provider, usage), the pure half of
                    views/chat.js messageCostUsd (tier-aware, cache multipliers), so Settings says
                    Chat's typical range with Chat's own formula; held EQUAL to the real messageCostUsd
                    by scripts/test-settings-page.js §6.
    next/views/team/  — Team's brain (2026-12-02): model.js (the words: pullState never "In sync",
                    sendState, combineState "N people sent since", listRows' one primary, the flow),
                    page.js (the list, one Shared Brain's page, the drawers: Invite, Start or join,
                    This connection, a person, a row), team.css (layout only, `tb-*`). Gathered by
                    views/shared.js's Team's brain block (registerView('shared'), no sidebar).
    next/views/home.js + next/views/home/ — Home (rebuilt v4.23.0): home.js gathers the local reads and draws;
                    model.js decides the needs; page.js draws Default Home; ask-box.js (the ask box's price and
                    domain, PURE), carry.js ("Carry on", PURE); home.css (layout only, `hm-*`).
                    work/{page,model,bars}.js + work.css — PRO'S HOME (one row per project, one box per day, bars that
                    speak: bars.js; GET /api/work).
    next/views/shared-brain/ — phase 5 release 2 (v4.7.0, CONTRACT-sharedbrain-v470): the Domain
                    page's SHARED BRAIN TAB on the kit. model.js — pure, DOM-free: the role, the ONE
                    status sentence, the "Next steps" checklist (ticked from last_push_at /
                    last_synthesis_at / last_pull_at and the invite mark), the rows' words, the D9
                    typical price words, the invite helper's token advice, Pro's figures and member
                    rows, the empty tab's words. page.js — DOM-free markup from kit parts only (row,
                    notice, status chip, table, overview strip); EMBEDDED_FLOWS names today's
                    views/shared.js markup it places (Replace token, the revoke panel and outcome,
                    the support line). shared-brain.css — layout only (`sbp-*`). views/shared.js
                    keeps the state, the actions and the listeners and gathers them into the model
                    (renderSharedTab); the full Shared Brain view is unchanged. Guards:
                    scripts/test-shared-brain-page.js, scripts/test-shared-brain-behaviour.js (the
                    REAL renderSharedTab in both modes); browser: scripts/e2e-shared-brain.mjs (world:
                    test-helpers/sb-world.mjs; model + GitHub stub: test-helpers/sb-model-stub.mjs).
    next/shared/overview.js — renderOverview() (v3.64.2): the ONE overview card, rendered by BOTH
                    the Domains page's OVERVIEW and the Context page's three-layer readings; kit
                    classes `cur-ov-*` carry every rule, the domain page's nine historical `dm-*`
                    tokens ride the same elements as opt-in ALIASES (`alias: 'dm'`), never the
                    kit's own names
    next/shared/section.js + section.css — the SECTION KIT (v3.89.0): renderSectionHead /
                    renderSectionTitle, renderCard, renderControlRow, renderFoldRows / renderFoldRow /
                    renderFoldItem, renderActionCard + actionChip, renderStatusLine — the Domain page's
                    section head, card, fold rows, Quick-maintenance card and the Shared Brain section's
                    status card, moved UNCHANGED (pixel-compared); Settings › MCP bridge is retired (v4.17.0)
                    objects; `cur-section/card/fold/action/status-line` carry every rule, `dm-*` /
                    `sb-sec-*` ride as opt-in aliases. Guarded by scripts/test-next-section-kit.js and,
                    for a page's rendered markup, scripts/test-helpers/page-contract.js
                    (scripts/test-next-page-contract.js holds the per-page registry)
    next/shared/pro.js + pro.css — the Pro switch (v4.2.0; v4.23.0: it changes Home only). initPro() (boot; a
                    localStorage mirror `curator-next-pro`, fail-safe off, then GET /api/config/ui-detail),
                    isPro(), setPro() (POST; revert + toast on failure), onProChange(), proSwitchHtml()
                    (the rail's one switch). scripts/test-pro-guard.js: nobody else reads it
    next/shared/format.js — kit v1 (2026-11-27): THE FIGURE. fmtCount / fmtPages / fmtSize
                    (ONE divisor, 1024) / fmtSizeDelta / fmtTokens (+ fmtTokenFigure, the meter's
                    ladder, which shared/bucket.js now calls) / fmtAge (age.js's ladder + input +
                    clock skew) / fmtUsd (formatUsdHonest). DOM-free. scripts/test-format.js scans
                    /next for local size, age and token ladders (named exceptions with reasons)
    next/shared/status.js + status.css, notice.js + notice.css, row.js + row.css,
    next/shared/tabs.js + tabs.css, table.js + table.css, object-page.js + object-page.css,
    next/shared/verbs.js — kit v1: the status chip (closed vocabulary), the notice (≤ 2
                    actions, "Why?"), the row (the whole row is the target), tabs + segmented
                    (roving focus; Pro tabs drawn only in Pro), the data table (aria-sort, Pro
                    columns, stacks < 900 px), the page anatomy and the verb list. Own the `kit-`
                    prefix; new views draw only these (docs/dev/decisions-app.md "The shared kit
                    (v1)"). scripts/test-kit-parts.js drives them in test-helpers/kit-dom.js
    next/shared/icons.js, labels.js + marker.css, button.js + button.css, brains.js,
    next/shared/viz.js + viz.css, bands.js + bands.css — KIT v2 (phase 6, release 6.0;
                    owner-approved 2026-12-01): the closed icon set (24 grid, 1.6 stroke); the
                    state marker (status.js marker(): shape + colour + word, five states, amber =
                    needs you only); tag · count · filter chip; buttons (primary / secondary /
                    destructive / quiet, md 32 / sm 28, AI-paid with its cost ON the button) and
                    the ⓘ toggletip (renderInfoMark in a floating kit-tip); the three brains as
                    data (BRAINS, the rail Home · Your brain · Team's brain · Agents' brain ·
                    Sync · Settings, labels overridable, no logo); the seven visuals (healthRing,
                    activityBars, stackBar, relay, stepsRail, readinessGrid, flowDiagram — the
                    picture aria-hidden, every fact also text); the five bands (glanceBand,
                    needsBand, recordBand, quietLine, pageBands on object-page.js). First page on
                    them: Projects (6.1); the rest follow in 6.2–6.5. scripts/test-page-language.js is the page-language
                    contract (docs/dev/decisions-app.md "Kit v2")
    next/shared/drawer.js + drawer.css — KIT v2, release 6.1: THE DRAWER, the one detail
                    surface — a payload of the shell's ONE reader (app.js openReader), not a second
                    overlay: drawerContent (kicker, title + ⓘ, marker + line, body, footer:
                    destructive left, Close right, ≤ 1 primary), drawerSection, drawerFacts,
                    drawerMarkup (app.js draws it) and trapTab (Tab stays inside). First user:
                    the Projects page (6.1). DOM-free; held by scripts/test-page-language.js
    next/shared/handoff.js + handoff.css — Projects round 3: the HANDOFF picture, the latest
                    note flowing into "Picks it up on this Mac" (one pick per agent harness)
    next/shared/diff.js + diff.css — round 3: the instruction block's word-level difference,
                    drawn without colour (gutter words "yours" / "current")
    next/shared/skeleton.js + skeleton.css — round 3: loading panes in their final shape
    next/shared/harness-pick.js + harness-pick.css — v4.11 (harness setup, D1/D2/D10): "Which do
                    you use?" — the search, the "Runs in …" line, the doors' groups, the picked
                    harness's head (one setup covers …) and its not-covered note
    next/views/harness-catalogue.js — v4.11: the install status's `catalogue`, read once per session
    next/views/connect-chat-model.js + connect-chat.js — v4.11: Your brain › Connect an AI app; no page opens it since v4.17.0
                    (pure model/markup, then the drawer; the flow is Setup's, setup/flows/connect.js)
src/dev/kit/        — the DEV-ONLY kit page (kit.html; kit.js for v1, kit-v2.js for v2), every part in every
                    state, both themes. Outside src/public/; served at /next/kit.html only with
                    CURATOR_KIT_PAGE=1 by src/routes/kit-page.js. scripts/kit-shots.mjs renders it
    next/shared/settings-file-banner.js — v4.1.2: the shell's persistent banner for a damaged
                    settings file (renderStatus danger, no Dismiss) and its Start fresh (confirmThen →
                    POST /api/config/settings-files/set-aside)
    next/shared/sidebar.js — renderSidebarHead/Group/Row() (v3.65.0): the ONE sidebar, rendered by
                    Domains, Context and Settings; `cur-sb-*` classes carry every rule, Domains'
                    historical `dm-row-*` tokens ride as an opt-in ALIAS (`alias: 'dm'`), matched
                    byte-for-byte after three normalisations, each proved inert by execution
    next/shared/row-motion.js — holdLeavingRows() / startRowMotion() / releaseHeldRows(): rows that open and leave instead of appearing and vanishing, by the Web Animations API (no transitionend, no style a patch would strip); createScrollFloor(): a scroll position that survives the page shrinking under it. Wiki health's press rule
    next/shared/morph.js — patchInPlace(): patch a live element until it equals a freshly composed one, keeping
                    every node it can (by key, then identical markup, then position). Never consumes the new tree, so a
                    caller can still replace the node whole if it returns false or throws. Used by Wiki health only.
    next/shared/monitor.js — renderMonitor() (v3.65.0): the ONE live-state reading you go and
                    read — a recessed mono block, key left value right, the app's `.fresh-dot` on
                    every time-based line — distinct from a fold row's `<summary>` (an incidental
                    reading) and from a `loud` entry (v3.16.1: a warning/cost/outcome, never
                    behind a chevron, always rendered outside `lines`). `renderDepthCell()`
                    (v3.65.1, additive) draws the app's THIRD visual channel — SIZE/SHARE, beside
                    TIME (the freshness dot) and WHICH DOMAIN (the identity dot) — as a cell
                    decoration inside a monitor line or a table cell only: never a time, never a
                    `<summary>`, never a sidebar row. Its length is `value ÷ budget` or
                    `value ÷ max(visible)`, always a NAMED denominator, in `shared/depth-bar.css`
    next/shared/depth-bar.css — the depth bar's rules (v3.65.1): three tones (neutral/identity/
                    danger) at an alpha anchored below the app's own `--mat-row-active` fill, never
                    louder than the row-selection state it sits beside; the value printed on top
                    keeps the ordinary 4.5:1 text floor even where the bar itself does not
mcp/              — My Curator: local read+write MCP server bridging the wiki AND working state to any MCP client
  server.js       — stdio-transport entry point (spawned by Claude Desktop as a child process)
  graph.js        — wiki parser: frontmatter, [[wikilinks]], backlinks, tag inventory (cached in-process)
  storage/
    local.js      — filesystem adapter; resolves domains path from arg/env/.curator-config.json/default
  util.js         — shared helpers: isValidDomain, isValidSlug, normaliseSlug, resolveNodeSlug
  tools/
    index.js      — tool registration hub (the `tools` array is the authoritative
                    tool list: 27 tools in v4.26.0) + response-size guard (MAX_RESPONSE_BYTES = 400 KB,
                    ~100 k tokens, with progressive trim)
    catalogue.js  — pure data list of the 27 tools (name, capability group, mutates, short purpose)
    domains.js, index-tool.js (get_index: views, paging, slugs — v3.83.0), search.js, nodes.js, connected.js, summary.js,
    cross.js, overview.js, tags.js, backlinks.js, raw-source.js   — read tools
    compile.js, health.js, dismissed.js, working-state.js, start.js (propose_start, get_start — v4.26.0) — write-block tools
desktop/          — the Electron shell (macOS .dmg and, since 2026-11-20, the Windows NSIS .exe). Own
                    package.json (Electron + electron-builder, devDependencies only). See desktop/README.md
  main.js         — main process: imports src/server.js in-process, one window, menu, tray, updater hooks
  electron-builder.yml — build config: asar false, publish null; `mac` (ad-hoc signed DMGs) and `win` +
                    `nsis` (per-user assisted installer, x64, unsigned, bundled MinGit, tray icons)
  build/          — icon.ico + tray.ico/tray.png/tray@2x.png (generated by make-win-icons.mjs from
                    images/applet.icns), installer.nsh (Welcome page, current-user-only install mode, the
                    uninstall/data-folder guard), entitlements.mac.plist
  lib/            — Electron-free, src-free modules the offline suites EXECUTE:
    after-pack.mjs / verify-version.mjs / adhoc-sign.mjs — the Mac afterPack (version, ad-hoc signature);
                    branches to win-pack.mjs on win32
    win-pack.mjs  — Windows afterPack + afterSign: version, node_modules, MinGit tree, notices, tray icons,
                    RunAsNode fuse; writes resources\app\.curator-bundle
    fetch-mingit.mjs — downloads MinGit, verifies size + SHA-256 against the pin, unpacks it to
                    desktop/vendor/mingit (gitignored), writes THIRD-PARTY-NOTICES.txt; refuses a
                    MinGit whose package list differs from mingit-components.mjs
    mingit-components.mjs — every MinGit component's licence and source; the 28 copyleft source
                    packages CI attaches to each release (size, and SHA-256 where published); the
                    full licence texts the notices print are in desktop/licences/mingit/ (pinned)
    dist.js / app-version.js — `npm run dist`: --mac on macOS, --win on Windows (fetches MinGit first)
    update-engine.js — createUpdateInstaller(platform): update-install-darwin.js (the Mac engine) or
                    update-install-win32.js (download, verify, PowerShell helper, silent NSIS run);
                    update-plan.js / update-plan-win32.js hold the decisions, update-download.js the
                    shared downloader, update-release.js the release pick (src/routes/config.js's)
    shell-platform.js — every win32 fork main.js makes, as pure functions (AUMID, close-to-tray, tray
                    clicks, tooltip clamp, About dialog)
    tray-glance.js (rows, pure) · tray-reader.js (when it reads) · tray-menu.js (native menu) ·
                    tray-place.js (a press's place) · menu-marks.js (five marks) · tray-popover*.js and
                    tray-icon*.js (Windows popover, icons): the v4.19.0 widget: three answers, one reading
                    (src/brain/glance.js). Gone in v4.19.0: tray-model, pulse-strip, menu-dots, resume-prompt,
                    menu-bars, tray-menu-win, tray-remote
    browser-cache.js: v4.19.0: the old `Cache` / `Code Cache` folders removed once, quietly (no HTTP cache)
    folder-dialog.js — the Electron folder dialog behind the pickFolder desktop hook
    menu.js       — the application menu (Mac app menu; Windows File / Edit / View / Window / Help)
scripts/
  measure-harness.js            — the MEASURING INSTRUMENT for harness reach (v3.63.0). Read-only;
                                  its header comment IS the operator protocol (arms A/B/C, N=4, one
                                  task that never mentions saving, an isolated fixture). Verdicts:
                                  not-measured | measured-no | measured-partial | measured-yes
                                  against --min-sessions (default 4). Same aggregation as the
                                  capture route — one function, two callers
  inject-summary-backlinks.js   — retroactive backlink repair for existing summaries
  fix-wiki-duplicates.js        — one-time entity/concept deduplication
  fix-wiki-structure.js         — one-time migration from non-canonical folders
  bulk-reingest.js              — re-ingest all raw files in a domain
  repair-wiki.js                — comprehensive wiki repair (cross-folder dedup, link normalization, backlinks)
  build-app.sh                  — rebuild The Curator.app from the AppleScript template
  test-*.js                     — the suites; scripts/run-tests.js is the manifest (OFFLINE / LIVE). v4.2.1 added
                                  test-sync-deletion-guard.js (the deletion guard: 95 checks). v4.1.2 added:
                                  test-sync-folder-safety.js (argv git, the folder guard, connect rollback,
                                  second-computer Merge/Pull), test-config-durability.js and
                                  test-config-durability-ui.js (damaged settings files, the banner, the routes),
                                  test-sharedbrain-safety-v412.js, test-mcp-install-safety.js,
                                  test-win-atomic-write.js, test-win-setup-check.js, test-setup-panel-model.js (the Setup panel; replaces the retired test-onboarding-steps.js and test-next-onboarding.js),
                                  test-credential-kept-copies.js (kept settings copies are credentials),
                                  test-sharedbrain-empty-repo.js (Pull on a repository with no commit).
                                  v4.2.0 added: test-pro-mode.js (the uiDetail field, the routes,
                                  shared/pro.js, the rail and Settings switch, the visual signature),
                                  test-pro-guard.js + test-helpers/pro-guard.js (`proGuardFaults`:
                                  nothing Pro-only is or holds a warning, cost, refusal, confirm or
                                  outcome; `parityFaults`: the simple view says every warning Pro
                                  says), test-context-setup-modes.js (Context steps 4 and 5 in both
                                  modes), test-listbox-hover.js (a visible listbox hover in both themes)
domains/
  <domain>/
    CLAUDE.md         — domain schema (system prompt for LLM)
    raw/              — uploaded source files (gitignored, local only)
    wiki/
      entities/       — people, tools, companies, frameworks
      concepts/       — ideas, techniques, principles
      summaries/      — one page per ingested source
      index.md        — master page catalog (kept complete by ensurePagesInIndex; rebuilt by Health)
      log.md          — chronological ingest history
    state/            — working state (v3.17.0). SYNCED, unlike raw/: project.md +
                        <scope>/<machine>/current.md + journal.jsonl +
                        [<project>/]foundations/manifest.json + <slug>.md (tier 0, v3.59.0:
                        verbatim canonical documents, replaced whole, sha256 freshness; ownership
                        set once via init, v3.61.0 — ready-made skeletons when curator-owned,
                        mirrored byte-for-byte when repo-owned, edited by the human in the app
                        only on the curator-owned side; born REMOTE since v3.65.0 — init takes a
                        GitHub `remote` + `tokenSource`, the read runs first, nothing is written
                        unless every document is in hand) +
                        [<project>/]project.json (v3.65.0: `knowledgeDomains` — which wikis a
                        project's knowledge lives in; curator metadata written by the app only,
                        absent = the containing domain with `knowledgeDomainsDefaulted: true`, at
                        most 12)
    conversations/    — saved chat threads (gitignored)
docs/               — user-facing documentation
  install-windows.md — one-page Windows install handout (v3.87.0); the full text stays in user-guide.md
  windows-app.md — the Windows app's user guide (2026-11-20): install, SmartScreen, data folders, updates,
                    tray, one-click Claude Desktop, bundled git, folders, uninstall, coexisting with the browser install
  spec/working-state-v1.md — the PUBLIC on-disk format (v3.63.0), versioned `working-state/1`: a
                    promise to people who cannot read this source, and therefore pinned to the live
                    constants BY EXECUTION in scripts/test-spec-working-state.js. Change the store's
                    grammar or a budget and that suite reds until the spec follows.
```

## v4.12.0 additions

```
src/brain/computers.js         — C-1: the computer file (name rule, one writer, reader)
src/brain/installs.js          — every Curator install on this computer (moved from routes/setup.js)
src/brain/in-use.js            — C-3: inUseOf, CLIENT_TO_HARNESS (pure)
src/brain/backup-needs.js      — C-10: Backup's needs as data (pure)
src/brain/time-machine.js      — C-9: tmutil read-only line
src/brain/raw-names.js         — C-12: garbled original names (detect, plan, apply)
src/brain/quiet-tick.js          — v4.19.0: the two once-a-minute background looks rest until something changed
src/brain/team-merge.js         : v4.19.0 one person's `team` record after presses on two of their computers (pure; called by sync-records.js)
src/brain/team-view.js          : v4.19.0 Team projects: formats, limits, validators, the offer hash, the one rule that turns branches into a view (pure)
src/brain/team-record.js        : Team projects: EVERY press of a person (start, join, answer, orchestrator, share, leave, remove, stop, undo, settle). Routes and the app only; never mcp/, src/cli/ or the transport
src/brain/sharedbrain-team.js   : Team projects: the transport over GitHub's REST API (no git process): one branch per person and computer; Enterprise-licensed like the other Shared Brain files
src/brain/sharedbrain-team-check.js: the one pure rule that decides who pushed a copy
src/brain/glance.js             : the widget's one reading (Home's three answers); src/routes/glance.js is GET /api/glance
src/brain/widget-signal.js      : how the widget hears the app's tick and Home (one listener, none when the widget is off)
src/brain/project-reads.js      : a read of a project on this computer is kept as proof of "Can continue" (`<user data>/.project-reads.json`, 0600, never synced)
src/brain/page-path.js          : relPathOf(): a wiki page has ONE spelling on every system
src/routes/team.js              : /api/team/* (options, start, connect, find, join, answer, share, leave, stop, remove, orchestrator, undo, check, sent, held)
src/public/next/shared/arrivals.js: the ONE answer to "is everything in step?" for Home, Tasks, Setup and the widget
src/public/next/shared/while-visible.js: repeating timers that rest while the window is hidden
src/public/next/shared/still-order.js: a drawn list keeps its order while somebody is about to press a row (Agents' brain's list, Home's Needs you)
src/public/next/views/setup/flows/team*.js: Setup's Team flows (start, join, leave, remove, stop, what the team sees)
src/routes/work.js + src/brain/work-history.js : v4.23.0: GET /api/work, Pro Home's counts over listProjectSaves (no git, no timer, nothing written)
src/brain/handoff-format.js + handoff-files.js + handoff-keeping.js : v4.24.1: every handoff kept in full (the day file, its one append, what is known about it)
src/brain/handoff-days.js + src/public/next/views/projects/day/ : v4.24.1: older handoffs, day by day: the texts Backup's history still has, the search, the day view (door.js opens it from any page)
src/public/next/shared/map-door.js + map-door-wire.js : v4.24.1: the Map button on every page with a brain, its press and the way back
src/public/next/shared/waits-for-you.js : v4.24.1: which needs light the dot
src/public/next/shared/not-used.js + src/brain/not-used.js : v4.24.1: Not used in this project, the rule and its server half
src/public/next/views/settings/keep-handoffs.js : v4.24.1: the switch Keep every handoff in full
src/brain/first-step.js : the first next step of a handoff, one line (All projects, Pro's Home)
src/routes/continue.js + src/brain/continue-agent.js + src/brain/agent-links.js : v4.24.0: "Continue…": the panel's facts and ticket, and the ONE press that opens Claude or Codex with the words typed (closed link table, `open -b`, macOS)
src/routes/agent-proof.js + src/brain/agent-proof.js : v4.24.0: did the agent that was just connected read the brain? From the usage log; nothing written
scripts/e2e-page-size.mjs : v4.23.0: every page under its ceiling of words and controls, in the browser (needs and the person's own text never count)
src/public/next/views/projects/continue/ : v4.24.0: "Continue…": model.js (the words, the order; the server composes with it too), page.js (the panel), wire.js (one listener for every [data-continue])
src/public/next/views/home/first/ : v4.24.0: the first ten minutes of a new person (key, one article, its pages, the first question)
src/public/next/views/setup/proof/ : v4.24.0: "See that it works": a sentence to paste and what The Curator saw of it
src/public/next/views/setup/flows/orchestrate-start.js, prepare.js : v4.24.0: Orchestrate's first question (three pictures); a project's folder prepared in one press
src/public/next/views/projects/page.js : v4.23.0: a project is ONE page (projectPage); timeline.js is only the way of a finished task
src/public/next/views/projects/plan-view.js: the whole plan (SPEC.md), read only: ONE reader for Tasks and What they read (v4.21.1); its text is orchestration-view.js planPayload (GET …/plan)
src/public/next/shared/changed.js : v4.22.0: "something changed here", one event after a successful write (test-changed.js)
src/public/next/shared/live-steps.{js,css} : v4.22.0: work the person watches, as one picture that follows reported steps
src/public/next/views/sync/live.js : v4.22.0: Backup's picture and its one line, pure
src/public/next/views/setup/layers.js, parts.js : v4.22.0: the pages of Setup's blocks (Start, GitHub and your computers, Team, Connect another) and one part of them
src/public/next/shared/constellation/overlay.js : v4.22.0: the Map's words and lines, kept and moved so that a frame adds no element (test-constellation-overlay.js)
src/public/next/views/projects/team.js, team-wire.js: the project page's Team parts (accepting, who plans, held changes)
<user data>/.team/              : Team projects: index.json, read-only copies of others' branches, send records, lock (paths.js getTeamDir; never under domains/)
scripts/live-team-check.mjs     : the live GitHub test a person runs (two tokens, asked there, never in a chat); scripts/fixtures/fake-github.js is the suites' GitHub
scripts/resource-gate.mjs       : the release's idle-cost measurement (operations.md); --state long (v4.20.0) via test-helpers/long-run.mjs
src/brain/github-access.js      : every GitHub token of this computer as rows, the one look at GitHub, and the save through the writers that exist (v4.20.0)
src/brain/cloud-index.js        : Claude & ChatGPT (v4.21.0): builds the cloud index (pure); cloud-index-read.js answers the 13 read tools from it (the Worker runs it); docs/dev/cloud-index.md
src/brain/cloud-publish.js      : publishes the index to the hidden branch curator-cloud as a job beside the backup, only when Claude & ChatGPT is on
src/brain/cloud-index-worker.js : v4.22.0: builds the index in a worker thread, so the app stays responsive
src/brain/cloud-deploy.js       : deploy, update, remove the person's Worker over the Cloudflare API; pairing code, sign-out, server status, the read token (admin channel); WORKER_CONTRACT, CF_TOKEN_LINK, CF_WORDS
src/brain/cloud-config.js       : Claude & ChatGPT's synced settings (`<knowledge folder>/.curator/cloud/<install-id>.json`), the local admin secret (`.cloud-admin.json`, 0600) and publish record (`cloud-published.json`)
src/brain/cloud-connector-state.js : Home map's Claude & ChatGPT node (`/api/presence` field `cloud`)
src/routes/cloud.js             : /api/cloud (status, deploy, update, remove, forget-token, check, pairing-code, sign-out-all, read-token, domains, saves, recording)
src/routes/cloud-saves.js       : /api/cloud-saves (v4.25.0): Look (GET /, GET /one, POST /plan-read, /bring-back, /set-aside), backed by cloud-look.js
src/brain/brain-label.js        : whose words a brain holds (Shared Brain or cloud brain), in one place for the app and the MCP
src/brain/cloud-save-shape.js   : pure checks on the shape, names, sizes and secret-safety of a cloud save request (pages, briefs, handoffs)
src/brain/cloud-brain.js        : how the local app and the phone/web server know what came through Claude or ChatGPT
src/brain/cloud-manifest.js     : what this computer tells the person's server with a backup (`cloud` in `manifest.json` on `curator-cloud`)
src/brain/cloud-take.js         : how the saves come from the person's own server to this computer, a piece at a time
src/brain/cloud-unsent.js       : the saves this computer took from the person's own server, until GitHub has them; keeps whole texts and puts back unsent changes
src/brain/cloud-home-gate.js    : asks again at home whether a text from the phone may be written here, now
src/brain/cloud-home.js         : what of Claude & ChatGPT needs the person: Home's rows, and what he has seen of them on this computer
src/brain/cloud-make.js         : one save from the phone, made into local pages, a handoff or a plan by the app's own writers
src/brain/cloud-fold.js         : all saves from the phone that wait on this computer, made one after the other and recorded in the ledger
src/brain/cloud-fold-check.js   : which lines of a cloud save do not stand in the files the app made of it
src/brain/cloud-ledger.js       : what became of each save of a server, and up to which number (`through`) the server may let go
src/brain/cloud-backup.js       : coordinates bringing home what Claude and ChatGPT saved on the person's own server during Back up now
src/brain/cloud-look.js         : what came from Claude and ChatGPT, what became of it, and what the person can do about it
src/public/next/views/setup/flows/phone.js : Setup › Agents › Claude & ChatGPT (four steps, two live pictures, the row's page, Remove); phone-saves.js ("May save" and "Waiting"), phone-stop.js (Remove while saves wait)
src/public/next/views/home/look.js, look-page.js : Look ("From Claude & ChatGPT" drawer: unread plans + "I have read it", saves, Undo, Bring it back, Put it aside)
src/public/next/views/setup/flows/blocked.js : why Connect is withheld for the Claude app, every code: title, steps, one control (v4.21.1)
cloud/worker/*.js               : the Claude & ChatGPT server (a Cloudflare Worker): index.js, mcp.js, tools.js, github.js, state.js, pages.js, catalogue.js, util.js, records.js, saves.js, gate.js, writers.js, admin-saves.js, overlay-pages.js, overlay-projects.js, questions.js; vendor/workers-oauth-provider.js (vendored, unmodified, MIT)
scripts/check-built-app.mjs     : the BUILT Mac or Windows app against the repository: every file the app opens (test-helpers/runtime-files.mjs derives them from the code) is inside, unchanged; run by desktop-dmg.yml (v4.21.1)
cloud/dist/worker.mjs           : the built server, committed; scripts/build-cloud.mjs builds it (`--check` fails when stale)
src/brain/github-access-seen.js : what GitHub last said about each saved token, kept on this computer (`github-access-seen.json`); no token in it, no network
src/public/next/shared/github-step.js : the three steps that make and enter a GitHub token, the address of GitHub's form, and the check in words (v4.20.0)
src/brain/remote-instructions.js: asks a project's own remote, by content, whether it holds the agent instructions of this folder (v4.26.0); reached only from GET …/connect/sent while Setup is open; in the app's own bare copy (`<user data>/remote-check/`), no program of a repository runs, nothing asks to sign in
src/brain/pull-check.js         : asks GitHub, read-only, whether the pull requests of tasks in review were merged (v4.20.0); reached only from POST …/tasks/github
src/brain/pass-check.js         : asks GitHub, read-only, whether the tasks sent to the cloud are really there (v4.27.0); same route, same limits
src/brain/pass-reports.js       : what the agents reported of work in the cloud (project page and Home); words in shared/pass-words.js, the line in shared/pass-view.js; docs/architecture-pass.md
src/brain/pull-seen.js          : that answer as kept in `<user data>/pull-requests-seen.json`, and the one place it meets the board (`withPulls`); no network
src/brain/pull-opened.js        : which merge pull requests this person opened here, kept in `<user data>/pull-requests-opened.json` (v4.26.1): the message is calm until news or 24 hours; no network
src/brain/copy-folders.js       : whether both folders of "exists twice" are still there; a disk that does not answer is not gone (v4.26.1)
scripts/clock-sweep.mjs, .c     : runs suites with the clock set ahead and names those that go red by themselves (v4.26.1; not part of npm test)
src/brain/team-choices.js       : this computer's own choices about Team projects, kept in `<user data>/setup-team-choices.json` (`left`: "Leave it as it is"; `apart`: "Not on this computer", a project whose GitHub token this computer will not have)
scripts/e2e-team-people.mjs     : four invented people on five computers from start to stop, real pointer presses, fake GitHub (LIVE_LOCAL; helpers scripts/test-helpers/team-computers.mjs, team-net.mjs, team-sandbox.js, team-world.mjs)
scripts/fixtures/resource-budget.mjs, write-counter.mjs, clock-shift.mjs : what the app may cost (one place), a preload that counts bytes written, a clock a test may move
scripts/test-helpers/own-temp.cjs : removeOnExit(): a suite's temp folders are deleted on exit, a throw, Ctrl-C and SIGTERM
src/brain/health-background.js — C-7: the idle background Health scan
src/routes/computers.js        — /api/computers, PUT /this, /api/presence
src/routes/raw-names.js        — /api/raw-names/preview, /fix
scripts/fixtures/contract-v412/ — one example per new response (for the views)
scripts/measure-health-background.mjs — the C-7 load measurement (not a suite)
src/brain/constellation-graph.js  — the map beside Ask: graph from the reader's link index, hubs, same-name bridges
src/brain/constellation-layout.js — PURE seeded 3D force layout + placeNew
src/brain/constellation-cache.js  — one layout file per domain under <user data>/.constellation
src/brain/constellation-jobs.js   — the idle-only background job (one domain at a time)
src/brain/constellation-worker.js — the worker_threads entry (pure CPU)
src/brain/constellation-path.js   — Connect: binary-heap Dijkstra, hub penalty, bridges
src/routes/constellation.js       — /api/constellation/{:domain/layout,landmarks,path,status} (read-only)
scripts/fixtures/constellation/   — synthetic brains for the Constellation suites (world.mjs in memory;
                                    write-world.mjs on disk as wiki pages; answers.json for the stub)
src/public/next/shared/constellation/ — the map's stage (stage.js), ladder (tiers.js), labels, words (model.js),
                                    wait.js (the map is not there yet: states, card, how soon to ask again)
src/public/next/views/chat/map.js — the Map beside Ask's controller (split, full screen, Connect; CN-24
                                    the composer's selection chip, the plan, the ONE priced button; CN-25
                                    layers kept on this computer; CN-26 Keep ▾, views, Copy)
src/public/next/views/chat/selection-model.js — pure: Select and ask's words, the truth line from the
                                    plan, the button's state, the price from the plan, CN-24.11 notes
src/public/next/views/chat/keep-model.js — pure: Keep ▾'s words, the research page's outcome,
                                    saved views' list, Copy as Markdown
```
src/public/next/views/domain/published-dates.js — the "Add publication dates" drawer: the preview, one primary
                                    "Add N dates", the outcome with its undo pointer
src/public/next/shared/page-kind.js — ONE part for a page's type (pageKindTag over the kit's tag; the Map's dots
                                    by type come next release)


## v4.15.0 additions — Setup (replaces views/onboarding.js)

```
src/public/next/views/setup/     — the Setup panel (replaces views/onboarding.js): model.js (DOM-free:
                                   which sections show, never counts them itself), page.js (markup from the
                                   kit), wire.js (events), setup.css
src/routes/setup-connect.js      — /api/setup/connect: overview (the one count) · harnesses · plan · apply ·
                                   checklist · prompt · runs · undo-plan · undo · invite. Test seam
                                   CURATOR_TEST_SETUP_BIN_DIR (honoured only under CURATOR_TEST_INSTALL_HOME)
src/brain/setup-install/         — the ONE installer: plan.js (preview, no write) · execute.js (apply + undo,
                                   all-or-nothing, compare-and-swap) · json-merge.js · toml-append.js ·
                                   vendor-cli.js · skills-copy.js · section-write.js · runs.js (run log,
                                   backups) · lock.js · words.js · known-skills.json
src/brain/skill-versions.js      — v4.17.0 (A9): which shipped version an installed skill folder is
                                   (classifySkillFiles over known-skills.json); dependency-free, read by
                                   setup-check.js and setup-install/skills-copy.js
src/brain/harness-locations.js   — the verified per-harness location table (files, vendor commands)
src/cli/setup.js                 — `my-curator setup`, the same installer from a terminal
scripts/test-setup-*.js          — test-setup-connect-routes (routes + fixtures in scripts/fixtures/setup-api/),
                                   test-setup-install-{cli,json,section,skills,toml}, test-setup-runs,
                                   test-setup-panel-model, test-setup-routes, test-setup-check, test-setup-prompt;
                                   browser: scripts/e2e-setup.mjs (+ fixtures/setup-e2e-preload.mjs)
```

## v4.17.0 additions — one place to do, many places to see

```
src/routes/setup-overview.js     — GET /api/setup/connect/overview (v2: the computer, "What you came for",
                                   sections with items, route facts; ONE count) · /item (drill-in) ·
                                   PUT/DELETE /goals. src/routes/setup-connect.js gained the folder, travel,
                                   instructions (scan/apply), skills and extension routes; the legacy
                                   /api/mcp/install/plan|apply answer `retired` (410)
src/public/next/views/setup/     — items.js (every item opens in the panel) · target.js (the door API:
                                   section / item / flow / step) · flows/{connect,custom,folder,instructions,
                                   skills,add-computer,backup-connect,goals,extension,page-door}.js
src/public/next/shared/          — route.js (routeOf: the route mark's words) · travel.js ("How it travels") ·
                                   project-mark.js (projectMark: the one need reading) · docs-links.js
src/brain/setup-install/         — + instructions-scan.js (which file each harness reads; the six-row rule) ·
                                   exclude-write.js (.git/info/exclude, "keep it on this computer only") ·
                                   bin-capability.js (the vendor binary by capability, not PATH order) ·
                                   mcpb.js + mcpb-shim.template.mjs (the Claude app extension: built, not on)
src/brain/git-facts.js           — read-only git facts for a project folder (argv, never fetches)
scripts/test-doors-{agents,others}.js, test-one-control-per-action.js (G1/G2/G7), test-kit-adoption.js (G3),
test-setup-{four-harnesses,hardening}.js, test-bin-capability.js, test-skills-status.js, test-mcpb-*.js
docs/multi-harness-architecture.md — the public technical model (channels, one writer per file, Setup)
```

## v4.24.0 additions — Pro's pictures, one list of models, the kept token, signing

```
src/brain/all-projects.js + src/routes/all-projects.js : All projects (Pro), from readings that exist; nothing written
src/brain/live-marks.js + public/next/shared/live-marks.js : words asked every 5 s while a live picture is visible
src/brain/model-choice.js, model-results.js(.json), openrouter-hosts.js, agreed-prices.js + src/routes/models.js : the one list of models, its test results, no-storage hosts, agreed prices
public/next/shared/model-chooser.js, views/settings/{ai-tab,models-card}.js : the list drawn; Settings' AI tab
public/next/shared/{agent-rows,agent-place,short-list}.js : one row per agent and computer; where an agent lives; short lists
public/next/views/home/pictures/ : Pro's Home pictures (who works where, how knowledge moves)
public/next/views/projects/pictures/ : a project's three tabs in Pro · views/projects/all/ : All projects
src/brain/{shell-keys,drop-shell-keys,same-user}.js : keys of the shell left alone; is this press from my user account
mcp/shared-label.js : a Shared Brain copy says whose words it holds
desktop/signing/ : signing, ready and off (plan, signed config, build, dry run; not packed)
scripts/check-signing.mjs, free-port.sh, model-test-round.mjs, model-round/{guard,world}.mjs
scripts/test-{home-who,home-map,project-pictures,agent-rows,old-save-names,all-projects,live-marks,continue,first-ten,agent-proof,orchestrate-start,agent-place,short-list,cloud-token,edges-v4240,desktop-signing,model-choice,model-chooser,model-round,no-raw-hex}.js
scripts/e2e-{all-projects,home-pictures,real-shape}.mjs, test-helpers/{squeezed,yaml-mini}.*
```

## v4.26.0 additions — start lists, workers, compact Home, live flow, one delete card, put-away

```
mcp/tools/start.js               : propose_start (write) and get_start (read); cannot import start-run, start-undo or routes/start
src/brain/start-list.js          : closed schema validation and local store (<user data>/.start/lists/) for start lists
src/brain/start-check.js         : read-only checks and basis hashing for a start list
src/brain/start-page.js          : page payload for a start list and cross-computer seen tracking (.start/seen.json)
src/brain/start-run.js           : executes start-list steps from the ticket's snapshot; Finish resumes unproven steps
src/brain/start-runs.js          : local run notes (<user data>/.start/runs/) and unfinishedStartPaths() gate
src/brain/start-undo.js          : 30-day Undo of a start run (sets started off, undoes installer runs, trashes untouched targets)
src/brain/start-record.js        : pure read and symmetric merge of project.json's started key
src/brain/workers.js             : pure rules for workers.json (cleaning, caps, 5-min gate, TTLs, ageing, worker states)
src/brain/workers-file.js        : read/write <scope>/<machine>/workers.json with cross-process lock under .workers-locks/
src/brain/room.js                : samples this computer's CPU load and free memory (room snapshot)
src/brain/last-failure.js        : persists the last backup failure across restarts (<user data>/last-backup-failed.json, 0600)
src/brain/delete-facts.js        : otherComputersFollow() — whether another computer backs up to the same knowledge repo
src/routes/start.js              : /api/start/* (list overview, page, ticket, press, put-away, parent, seen)
src/routes/press-gate.js         : one-use in-memory press tickets (ownPage, issueTicket, takeTicket, isTicketRequest)
src/public/next/shared/live-flow.js : browser half of shared/live-steps.js (layLines, elbowPath, curvePath, journey, glow, slideIn)
src/public/next/shared/delete-card.{js,css} : one delete card for everything moved to the Trash, plus Undo line
src/public/next/shared/put-away.js : "OK" and "Not now" for every warning, shared page state and one listener
src/public/next/views/start/     : model.js, page.js, wire.js, client.js, start.css — the page of one start list
src/public/next/views/home/needs-near.js : compact Needs you card and in-place fold (Pro and Simple)
src/public/next/views/home/backup-state.js : pure Backup state model shared by Pro's "Your backup" card and Needs you / foot
src/public/next/views/home/pull-asker.js : on-view GitHub merge-PR checker for Pro's Home (cap 5, least-recently-asked)
src/public/next/views/home/work/day-line.js : one-line day track (up to 7 stops) and "you stopped here" bookmark
src/public/next/views/home/pictures/plans.js : "Left of each plan" strip (5 h / week figures, Most room now)
src/public/next/views/home/pictures/who-flow.js : lines, pointing and real-event motion for "Who is working where"
src/public/next/views/projects/all/facts.js : All projects agent/worker facts derived through Home's whoModel / plansModel
src/public/next/views/projects/ideas.js, ideas-wire.js : phone ideas on a project page (Give it, Delete via delete-card)
```

