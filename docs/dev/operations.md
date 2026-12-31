# Operations — environment, config and scripts

> Moved out of the auto-loaded `CLAUDE.md` on 2026-09-23 **verbatim** — each bullet, table and code block below is the text `CLAUDE.md` carried, copied by line range; only root-relative link targets were rebased by `../../` because this file lives two folders down. Nothing was reworded or shortened. `CLAUDE.md` keeps a one-line rule per bullet that points here.

## Environment & Config

```
.curator-config.json    — UI-managed config (API keys, domains path) — never committed
  geminiApiKey          — Google Gemini key (set via Settings tab / onboarding wizard)
  anthropicApiKey       — Anthropic Claude key (set via Settings tab)
  domainsPath           — custom path for domains/ folder (set via UI)

.env                    — developer fallback for API keys (never committed)
  GEMINI_API_KEY        — Google Gemini (default, recommended)
  ANTHROPIC_API_KEY     — Anthropic Claude (alternative)
  LLM_MODEL            — optional model override
  DOMAINS_PATH         — optional custom path for domains/ folder

.sync-config.json       — GitHub sync credentials (never committed)
```

**Key priority:** `.curator-config.json` (Settings UI) takes precedence over `.env` for API keys.
**A key that only stands in the shell is not used (v4.24.0).** `server.js` and `mcp/server.js` take `GEMINI_API_KEY`, `ANTHROPIC_API_KEY` and `OPENROUTER_API_KEY` inherited from the shell (or Windows' user variables) out of their own environment before `.env` is read (`src/brain/shell-keys.js`); the shell is untouched. A developer who means to hand the app its keys that way sets `CURATOR_USE_SHELL_KEYS=1`. `CURATOR_SHELL_KEYS_LEFT` is internal (names only, so a restarted server can still say why).
**LLM selection:** dispatch is still on `getActiveProvider()`, but **last-saved-wins is retired** (v3.45.0, "Option B"). Saving a key sets the active provider **only when nothing is active yet** — i.e. on the first key of a fresh install; after that the key is saved and the build lane does not move, and the save reports the deferral rather than performing it. **Choosing the build model is the writer from then on**: `POST /api-keys/build-model` sets both the model and, with it, the provider — one gesture, at the surface whose whole subject is what builds your knowledge. **Disconnecting the ACTIVE provider falls to the cheapest measured connected provider** (`clearApiKey` takes a `rank` and a `canActivate`, verifies the ranked proposal is the same SET before trusting it, and records `null` — the decision — when every candidate is refused, because an ABSENT field is what the legacy ladder re-infers from). Set **`ACTIVE_PROVIDER_DERIVED = false`** in [src/brain/config.js](../../src/brain/config.js) to restore last-saved-wins wholesale. `getProviderInfo()` in `llm.js` honours the resolved provider, falling back to whichever provider still has a usable key if the active one's key is missing. Gemini-first-if-both applies only to **legacy configs with no `activeProvider` field**. The cost is stated rather than hidden: a user pasting a key in order to SWITCH now needs one more click — taken knowingly, because the silent version moved the build lane and the bill without asking.
**Default models:** pinned in `DEFAULTS` in [src/brain/llm.js](../../src/brain/llm.js) — currently `gemini-3.5-flash-lite` (since 2026-11-07; 2.5 retired) / `claude-haiku-4-5` (Haiku is the low-cost tier chosen to match Flash Lite's cost profile; opt into Sonnet with `LLM_MODEL` in `.env`). `claude-haiku-5-5` (added 2026-10-08, $0.10/$0.50 up to 100k prompt tokens, $0.50/$2.50 above) is cheaper and may build, but is deliberately NOT the default (the default moves only when it is retired). Its tiered price is charged per call through `priceUsageUsd` and estimated through `estimateCallRates` (`TIERED_PRICES` in `llm.js`). The Anthropic catalogue is the current generation and the one before it (Haiku 5.5/4.5, Sonnet 5.5/5, Opus 5.5/5); older ids are in `RETIRED_MODELS`, and a stored pick of one is moved forward at server start (`migrateRetiredModelSelections`, notes in `.curator-config.json` → `modelMigrationNotes`, served on `GET /api/config/model-retirement`, cleared by `POST /api/config/model-retirement/dismiss`). Full record: [docs/model-lifecycle.md](../model-lifecycle.md#the-anthropic-55-generation-and-tiered-pricing-2026-10-08).

---

## Scripts Reference

```bash
# Run the test suite (v3.0.1-beta.21+)
npm test            # OFFLINE suites only — fast, free, no network, no API key.
                    # The suite list is the OFFLINE array in scripts/run-tests.js
                    # — read it there; the count moves nearly every release.
                    # Safe to run anytime / in CI.
                    # Children are spawned with API/network credentials stripped,
                    # so a mis-classified suite can never make a paid call.
npm run test:live   # OFFLINE + LIVE suites. LIVE suites hit real
                    # Gemini/Anthropic/GitHub and need keys in .env; each one
                    # self-skips (exit 0) if its key is missing. Costs a few cents.
                    # Live suites get transient-error tolerance (v3.0.1-beta.26):
                    # a provider 503 / dropped stream is reported "inconclusive",
                    # not a failure. See ci-flake.js + CONTRIBUTING.md.
node scripts/run-tests.js --live-only   # the LIVE suites alone: what CI's live job runs, after its
                    # offline job passed on the same commit (v4.26.1). --list prints, runs nothing.
# Manifest of which suites are offline vs live lives in scripts/run-tests.js.

# THE LIVE GITHUB CHECK FOR TEAM PROJECTS (a person runs it; two tokens, asked there, never in a chat; an empty private repository you delete after):
node scripts/live-team-check.mjs        # who pushed? GitHub must name the real account. Run so far (2026-12-15): two organizations, two personal accounts (the last complete). Still unmeasured: a fine-grained token for the second person, a member with read only. A person runs it, never an agent; see CONTRIBUTING, "Testing Team projects"

# SIGNING, ready and off (v4.24.0); how: desktop/signing/README.md
node scripts/check-signing.mjs --mac "<The Curator.app>"          # what Apple would refuse in a BUILT app (also --dmg, --win); reads only
node scripts/run-tests.js test-desktop-signing.js                  # the pure judging and the signing plan

# THE TEST ROUND FOR MODELS (v4.24.0). COSTS MONEY with --run; without it, a plan. Hard limit $10 per round id, ledger ~/.curator-model-round/
node scripts/model-test-round.mjs

# FREE THE APP'S PORT, ending only this install's own server (v4.24.0; the Mac launcher uses it)
bash scripts/free-port.sh 3333 "$PWD"

# THE PHONE AND WEB SERVER BUNDLE (v4.21.0):
node scripts/build-cloud.mjs            # builds cloud/dist/worker.mjs from cloud/worker + mcp/tools (committed; no app version embedded)
node scripts/build-cloud.mjs --check    # fails when the committed bundle is stale; release.js runs it. Suites: test-cloud-{index,publish,worker,deploy,parity}.js
                    # Measured speed (free plan, 10 ms CPU): see docs/dev/cloud-index.md; a cold isolate can exceed it on a very large brain (Error 1102; Workers Paid is the remedy).

# THE RESOURCE GATE (before a release; no browser, $0; about 3 x the minutes):
node scripts/resource-gate.mjs --minutes 5         # an idle hour of the app's server: no window, Home, Setup
node scripts/resource-gate.mjs --state work        # v4.24.0: Pro's three live pages beside an agent that asks every 3 s (part of the first line too)
node scripts/resource-gate.mjs --state home --crew  # v4.26.0: Home beside three agents in the cloud and two reported plans; the same limits
node scripts/resource-gate.mjs --minutes 5 --slow  # the same on a slowed-down computer (macOS, Linux)
                    # --state none|home|setup  --json <file>  --where (who wrote, who started git)
                    # Budgets: scripts/fixtures/resource-budget.mjs. It does NOT see the Electron processes.
node scripts/resource-gate.mjs --state drawing      # v4.20.0 (F53): each page of test-helpers/idle-page.mjs in a headless Chrome, left alone;
                    # renderer + GPU, % of one core, against IDLE_DRAWING_PCT (1 %). About 4 minutes. Part of --state all, not of --slow.
node scripts/resource-gate.mjs --state gone         # v4.25.0: each of 11 main pages with its server stopped (35 s wait, 20 s measured), 1 % of a core;
                    # 6 minutes, not part of --state all. It opens Settings on its first tab only.
node scripts/resource-gate.mjs --state long         # v4.20.0: does memory come back on a long day? 30 min (--minutes), server + MCP,
                    # heap after a forced GC, 3 x 1,500 invented pages, the page's timers at 10x. Budgets LONG_RUN. Calm hour only,
                    # never in --state all; under 30 minutes not a release result. Read the Electron processes by hand with
                    # `footprint -p <pid>` (Activity Monitor's Memory column), never RSS: RSS counts shared pages more than once.

# The verification harness (LIVE_LOCAL, a browser, $0; one heavy run at a time):
node scripts/world-computers.mjs up --computers 2   # 2-3 isolated local "computers", one shared
node scripts/world-computers.mjs down               # local bare Backup remote; prints the URLs
nice -n 10 node scripts/e2e-press-everything.mjs   # every screen, every press, each computer
                    # --matrix quick|full|draw  --only <regex>  --combo <regex>
                    # --screen-budget <s>  --out <dir>  (press-report.json, press-summary.txt)
nice -n 10 node scripts/e2e-computers-agree.mjs    # one number per question, across computers

# Four invented people on five computers, 13 steps, real pointer presses, a fake GitHub (LIVE_LOCAL; most of the time is the real minute a send waits):
nice -n 10 node scripts/e2e-team-people.mjs [--shots <dir>] [--keep] [--wall <min>]
# One suite, or a few, through the runner's private temp folder (deleted after each; prints the files left behind; exit 2 on an unknown name):
node scripts/run-tests.js test-team-merge.js [other-suite.js ...]

# Retroactive backlink injection (all domains)
node scripts/inject-summary-backlinks.js

# Single domain
node scripts/inject-summary-backlinks.js --domain=articles

# Dry run
node scripts/inject-summary-backlinks.js --dry-run

# ── The three DESTRUCTIVE wiki scripts share ONE argument contract (v3.6.1+) ──
# Name a domain, positionally or with --domain= (interchangeable; they must agree
# if both are given). --dry-run reports every change and writes nothing. --help
# exits 0. There is NO default domain and NO implicit all-domains mode: a bare
# invocation is REFUSED with usage text rather than guessing, because each of
# these rewrites and DELETES wiki files. An unrecognised -/-- token is a hard
# error, never silently skipped — silently skipping `--domain=X` is exactly how
# these scripts came to act on a domain the user never named (they fell back to
# a hardcoded `articles`, so `--domain=business` deleted files in `articles`).
# Domain names are validated as a single safe path segment.

# Deduplicate near-duplicate entity/concept files
node scripts/fix-wiki-duplicates.js articles
node scripts/fix-wiki-duplicates.js --domain=articles --dry-run

# Migrate non-canonical folders (people/, tools/) → entities/
node scripts/fix-wiki-structure.js articles
node scripts/fix-wiki-structure.js --all           # every domain — must be EXPLICIT
node scripts/fix-wiki-structure.js --all --dry-run

# Comprehensive wiki repair (cross-folder dedup, link normalization, backlinks)
node scripts/repair-wiki.js articles
node scripts/repair-wiki.js --domain=articles --dry-run

# Re-ingest all raw files in a domain (NOTE: positional only — this script does
# NOT accept --domain=, and costs real API spend)
node scripts/bulk-reingest.js articles
node scripts/bulk-reingest.js articles --delay=5000  # slower, for rate limits

# Rebuild The Curator.app (called automatically by update, or run manually)
bash scripts/build-app.sh
```

### Windows scripts (v3.87.0)

| File | What it is |
|---|---|
| `install.ps1` (repo root) | The one-line installer: `irm https://raw.githubusercontent.com/talirezun/the-curator/main/install.ps1 \| iex`. Pinned Node 24 LTS (v24.22.2; v26 became LTS only days before the release, CI tests on 22) + MinGit, each verified by a SHA256 written into the script; installs into `%LOCALAPPDATA%\TheCurator\runtime\{node,git}` (no admin, nothing on the system PATH); checkout at `%USERPROFILE%\the-curator`; `npm ci` (falls back to `npm install`) run as `<private node>\node.exe <private node>\node_modules\npm\bin\npm-cli.js` (absolute, never a bare `npm`, never `npm.cmd`, so cmd.exe never parses a user name); shortcuts `The Curator.lnk` and `Stop The Curator.lnk` on the Desktop and in the Start menu folder `The Curator`. Parameters: `-Branch` (default `main`), `-NoStart` (CI), `-InstallDir` (CI only), `-RepoUrl` (CI only: a PR or tag has no pushed branch, so CI clones the runner workspace). Idempotent: a re-run stops a Curator running from the checkout first (and starts it again in step 7), repairs the runtime, updates a clean checkout, restores a checkout whose only differences are deleted files or an npm-rewritten `package-lock.json` (`git checkout -- .`), leaves REAL local edits alone with a yellow notice and no update, recreates the shortcuts (minimised window style), and never touches `domains\`, `.env` or `.curator-config.json`. It stops with a plain message for: Constrained Language Mode, a MachinePolicy/UserPolicy execution policy of AllSigned or Restricted, Windows older than 10 1809 or not 64-bit, under 500 MB free on the runtime or checkout drive, an elevated run under a different account than the signed-in one, a runtime folder in use by another program (e.g. Claude Desktop), and an existing non-Curator `the-curator` folder. It writes `%LOCALAPPDATA%\TheCurator\logs\install.log` and sets `safe.directory` and `http.sslBackend = schannel` in the private git's own system config. |
| `scripts/windows/start-curator.ps1` | If a server already answers on the port, only opens the browser; otherwise starts `node.exe src\server.js` hidden with `CURATOR_NO_OPEN=1` and the runtime node + git first on `PATH`, logs to `%LOCALAPPDATA%\TheCurator\logs\server.log` (previous file kept as `server.log.1`), polls `/api/version` for about 45 s, opens the browser. The server is launched with ShellExecute on a hidden `cmd.exe` that appends to the log, passing the absolute `<checkout>\src\server.js` (Stop matches on it). The port is read like the server reads it: a `PORT` in the environment wins over the checkout's `.env`, default 3333. On failure shows a message box that names the log and says which of these it is: Node missing, files missing, port in use (naming the program), port reserved by Windows (EACCES), antivirus block, damaged modules, slow start. |
| `scripts/windows/stop-curator.ps1` | Stops node processes whose command line contains `<checkout>\src\server.js` (so a server re-spawned by the in-app Restart is caught too) and never any other node process. |
| `scripts/windows/curator-common.ps1` | Shared helpers. |
| Shortcut target | `powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "<checkout>\scripts\windows\start-curator.ps1"` (same for stop). |
| `CURATOR_WIN_NONINTERACTIVE=1` | Suppresses the message boxes (CI). |

**CI.** The job "Windows one-line install" (windows-latest, in `.github/workflows/test.yml`) runs `install.ps1` from the checked-out branch with `-Branch <branch> -NoStart -InstallDir <temp>`, starts the app, asserts `/api/version` answers, runs the stop script and asserts the process is gone and the port free, asserts both shortcuts exist with the right icon, and re-runs the installer to prove a planted `domains\x\wiki\a.md` stays byte-identical. It gates the release like the existing "Windows installer tests" job.

### Building the Windows app (2026-11-20)

The Windows app is built **on Windows** (a PC, or the `windows-latest` runner): NSIS, the exe's
version resource and the fuse check all run there. From a checkout:

```powershell
npm ci                       # the root runtime dependencies (no native modules)
cd desktop
npm install                  # Electron + electron-builder, devDependencies only
npm run dist                 # lib/dist.js: --win on Windows, --mac on macOS
```

`npm run dist` on Windows first runs `lib/fetch-mingit.mjs` (downloads MinGit 2.56.1, refuses it
unless its size and SHA-256 equal the pin, unpacks it to `desktop/vendor/mingit/`, gitignored, and
writes `THIRD-PARTY-NOTICES.txt`; `node lib/fetch-mingit.mjs --zip <file>` uses a file you already
have, held to the same pin), then runs electron-builder's own `cli.js` under the same node (the
`.bin` shim is a `.cmd`, which Node will not spawn without a shell). The equivalent by hand:

```powershell
node lib/fetch-mingit.mjs
npx electron-builder --win --config electron-builder.yml --config.extraMetadata.version=<X.Y.Z> --publish never
```

Output: `desktop\dist\TheCurator-<X.Y.Z>-x64-Windows-Setup.exe` and `desktop\dist\win-unpacked\`.
The build fails (afterPack / afterSign, `desktop/lib/win-pack.mjs`) on a 0.0.0 or mismatched
version, a missing `node_modules`, a MinGit tree that is not the verified one, missing notices or
tray icons, or the RunAsNode fuse off; it writes `resources\app\.curator-bundle`, without which the
installed app would keep the user's data inside the program folder. `win-unpacked` is for
inspection: it has no uninstaller, so it refuses to update itself (`not-installed-copy`). The tray
and app icons are regenerated with `node desktop/build/make-win-icons.mjs` (committed outputs; the
offline suite re-generates them and compares every pixel).

To run a built app in isolation (never against your real data), set `CURATOR_TEST_USER_DATA_DIR`,
`CURATOR_TEST_DOMAINS_DIR`, `CURATOR_TEST_MCP_LAUNCHER_DIR` and `CURATOR_NO_OPEN=1` first. The
offline suites for the Windows app run on any OS with injected platform and paths:
`test-paths-win32.js`, `test-desktop-win-build.js`, `test-desktop-update-win32.js`,
`test-desktop-shell-win32.js`, `test-win-folder-access.js`, `test-windows-words.js` (all in
`scripts/run-tests.js`).

## v4.12.0 environment

- `CURATOR_BG_HEALTH=1` — run the background Health scan in a test or isolated
  run (it is off whenever `CURATOR_TEST_USER_DATA_DIR` is set).
- `CURATOR_NO_BG_HEALTH=1` — never run it (wins over the above).
- `node scripts/measure-health-background.mjs [pages]` — the event-loop delay
  of a cold background scan on a synthetic domain (default 3,500 pages).
