import { displayFolderPath } from '../brain/display-path.js';
import { Router } from 'express';
import { existsSync, readFileSync, realpathSync } from 'fs';
import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import { getConfigFileStatus, setAsideDamagedConfig } from '../brain/config.js';
import { getSharedBrainConfigFileStatus, setAsideDamagedSharedBrainConfig } from '../brain/sharedbrain-config.js';
import { getConfig, setDomainsDir as writeDomainsDirSetting, getApiKeys, setApiKeys, clearApiKey, setActiveProvider, getActiveProvider, getDefaultDomain, setDefaultDomain, getSelectedModel, setSelectedModel, getEffectiveKey, getUiState, setUiState, getSetupState, setSetupState, getReleaseChannel, getReleaseRef, getBackgroundMode, setBackgroundMode, backgroundModeNames, getGithubReadTokenStatus, setGithubReadToken, clearGithubReadToken, getContextWindowSettings, setContextWindowSettings, getModelMigrationNotes, dismissModelMigrationNotes, getUiDetail, setUiDetail, getSetupDock, setSetupDock, getConstellationSettings, setConstellationSettings, validateConstellationPatch, getPlanningModelPick, setPlanningModelPick } from '../brain/config.js';
import { stopRunningJob as stopConstellationWorker } from '../brain/constellation-jobs.js';
// v3.65.2 — the GitHub read-only token's TEST route. The read client is the
// one implementation of GET-only GitHub plumbing (v3.63.0); this route reuses
// its token reader and its getRef rather than composing a second request.
import { readGitHubReadToken, createGitHubReadClient, parseGitHubRemote, isValidRef, sanitizeDetail, READ_ERROR_CODES } from '../brain/github-read-client.js';
import { getDomainsDir } from '../brain/config.js';
import { listOtherInstances } from '../brain/instance-probe.js';
import { listDomains } from '../brain/files.js';
import { identityMap } from '../brain/domain-identity.js';
import { getProviderInfo, getFallbackStatus, getDefaultModel } from '../brain/llm.js';
// Namespace import (NOT a named `{ OFFERABLE_MODELS }` import) is deliberate:
// this route is being written concurrently with the llm.js change that adds
// OFFERABLE_MODELS, so at any given moment the named export may not exist yet.
// A static `import { OFFERABLE_MODELS } from ...` would throw a SyntaxError
// ("does not provide an export named 'OFFERABLE_MODELS'") at module-load time
// and take down every route in this file. `llmModule.OFFERABLE_MODELS` is
// simply `undefined` until the export lands — resolveOfferableModels() below
// already treats a missing/non-object table as "no offerable models" rather
// than throwing.
import * as llmModule from '../brain/llm.js';
import {
  hasActiveWrites,
  conflictResponse,
  beginUpdate,
  endUpdate,
  isUpdateInProgress,
} from '../brain/write-registry.js';
import { APP_ROOT } from '../brain/paths.js';
import { getCapabilities, capabilityRefusal } from '../brain/install-mode.js';
import { getDesktopHook } from '../brain/desktop-host.js';
import { buildSubprocessEnv } from '../brain/subprocess-env.js';
import { scrubPaths } from '../brain/scrub-paths.js';
import { toUserError } from '../brain/user-errors.js';
import { pickFolderWin32 } from '../brain/win-folder-dialog.js';
import { pickFolderLinux, LINUX_NO_DIALOG_MESSAGE } from '../brain/linux-folder-dialog.js';
import { validateKnowledgeFolderPath } from '../brain/knowledge-folder-path.js';
import { isConfigured as isSyncConnected, isTrackedSyncFolder, syncFolderIsElsewhere, syncFolderUnrecorded } from '../brain/sync.js';
// NAMESPACE import, the same degradation contract as `llmModule` above: a
// not-yet-shipped export resolves to undefined and the route reports it, rather
// than failing this file's load and taking every config endpoint down.
import * as discoveryModule from '../brain/model-discovery.js';
// The RAW published list, used by POST /models/check for OpenRouter. Deliberately
// not `fetchOpenRouterDiscoveries`, which answers the narrower "eligible but not
// yet offered" question — see that route's docblock. A named import is safe here
// because this function has shipped since v3.15.0; `llmModule`'s namespace
// contract exists for exports that may not be in an older build.
import { fetchOpenRouterCatalogue } from '../brain/openrouter-adapter.js';
import { wikiPath } from '../brain/files.js';
import { stat as fsStat } from 'node:fs/promises';
import {
  assembleProbePrompt,
  estimateQualification,
  qualifyModel,
  isCancelledError,
  QUALIFY_DEFAULT_RUNS,
  QUALIFY_MIN_RUNS,
  QUALIFY_CALL_TIMEOUT_MS,
} from '../brain/openrouter-qualify.js';

const execAsync = promisify(exec);

// ── Test seams for the two capability-forked update handlers ────────────────
//
// These two aliases exist so the forked handlers can resolve `execAsync` and
// `fetch` from an INJECTED deps object while every call site inside their
// bodies stays byte-identical to the pre-fork source. The handlers declare
// function-scoped `const execAsync` / `const fetch` that shadow the module
// binding and the global; those consts need a default that is NOT the name
// they shadow (that would be a TDZ reference), hence the aliases.
//
// This is the same shape as compile.js's `opts.generateText` and
// ingestMultiPhase's trailing `llm`: null in production, and the ONLY way an
// offline suite can drive `POST /api/config/update` without running
// `git reset --hard` against the real checkout.
const defaultExec = execAsync;
const defaultFetch = (...args) => globalThis.fetch(...args);

/**
 * What to say when `git` is not on the subprocess PATH.
 *
 * Deliberately duplicated rather than shared with the sibling message in
 * `src/brain/sync.js`: the two name DIFFERENT actions ("update" vs "sync"), and
 * the only part that must not drift is the remedy. `scripts/test-install-mode.js`
 * asserts BOTH carry `xcode-select --install` and that NEITHER can be answered
 * with sync.js's "Repository not found" catch-all.
 */
const GIT_MISSING_MESSAGE = process.platform === 'win32'
  ? 'Git is not available to The Curator, so it cannot update itself. ' +
    'Quit The Curator (double-click "Stop The Curator"), then paste the one-line ' +
    'install command into PowerShell again: it repairs the private copy of git and ' +
    'keeps your knowledge folder as it is.'
  : 'Git is not available to The Curator, so it cannot update itself. ' +
  'On macOS, open Terminal and run `xcode-select --install`, then try again. ' +
  'If git is installed somewhere unusual, launching The Curator from a terminal ' +
  '(`npm start`) will pick up your shell PATH.';

// ── BOOT: re-admit the persisted OpenRouter catalogue ───────────────────────
//
// This module is imported by `src/server.js` during boot, so this runs once,
// before any request is served — which is what makes "a user who syncs and then
// restarts does not silently lose their models" true.
//
// IT IS NOT A TRUSTED LOAD. Every persisted spec goes back through
// `setOpenRouterCatalogue` -> `defineOfferableModel({dynamic:true})`, the same
// admission the network path uses, so a model that has since become
// inadmissible is dropped rather than grandfathered, and a hand-edited file
// cannot promote an entry into the lane that WRITES the user's wiki.
//
// WRAPPED, because a throw at module scope in a route file takes down every
// route in it — the failure shape `paths.js`'s per-call resolution rule and this
// file's own namespace-import comment both exist to avoid. A corrupt cache file
// must cost the user a re-sync, never a boot.
try {
  if (typeof llmModule.restoreOpenRouterCatalogue === 'function') {
    const r = llmModule.restoreOpenRouterCatalogue();
    if (r && r.restored) {
      // stderr, never stdout (v2.5.3: the MCP child reserves stdout for
      // JSON-RPC; this file is not on that graph, but the rule is house-wide).
      console.error(`[config] restored ${r.admitted} OpenRouter model(s) from the persisted catalogue` +
        (r.refused ? ` (${r.refused} refused on re-admission)` : ''));
    }
  }
} catch (err) {
  console.error(`[config] could not restore the persisted OpenRouter catalogue: ${err && err.message}`);
}

// ── BOOT: re-admit the user's own model qualifications ──────────────────────
//
// SEPARATE try/catch from the catalogue restore above, deliberately: these are
// two independent caches and one being corrupt must not cost the user the other.
// A shared block would let a malformed qualifications file silently discard a
// perfectly good 190-model catalogue.
//
// The same "not a trusted load" posture applies — `restoreLocalQualifications`
// drops any record that is not structurally sound, and a record only ever grants
// the build lane through `isLocallyQualified`, which re-checks live that the
// model is still offerable, still chat-only, and still one WE have never
// measured. A hand-edited file cannot promote a model we found unfit.
try {
  if (typeof llmModule.restoreLocalQualifications === 'function') {
    const q = llmModule.restoreLocalQualifications();
    if (q && q.restored) {
      console.error(`[config] restored ${q.count} local model qualification(s)` +
        (q.dropped ? ` (${q.dropped} malformed record(s) dropped)` : ''));
    }
  }
} catch (err) {
  console.error(`[config] could not restore local model qualifications: ${err && err.message}`);
}

// ── BOOT: refresh the OpenRouter catalogue when it is absent or stale ───────
//
// THE DEFECT THIS CLOSES. Until now the catalogue was populated ONLY by a user
// pressing Sync in Settings. Before that press, chat offered the 5 hand-measured
// OpenRouter routes; after it, ~190. Nothing anywhere said which state you were
// in, so the same app showed two very different lists on two machines — reported
// as "sometimes they show, other times they do not". A list that is silently
// partial is worse than a short one, because the user cannot tell it is partial.
//
// ── EVERY PROPERTY BELOW IS A REFUSAL TO MAKE BOOT WORSE ────────────────────
//
// IT DOES NOT BLOCK BOOT. Scheduled on a timer and never awaited, so module
// evaluation finishes and the server binds regardless. `.unref()` so a pending
// timer cannot hold the process open — which matters for the CLI/test paths that
// import this module and expect to exit.
//
// IT CANNOT THROW. The timer callback is wrapped, and the promise carries its
// own `.catch`. An unhandled rejection from a boot-time network call would be a
// crash on a machine with flaky wifi, for a refresh nobody asked for.
//
// A FAILURE LEAVES THE PREVIOUS CATALOGUE INTACT. Not a property of this block —
// a property of `syncOpenRouterCatalogue`, which reaches `setOpenRouterCatalogue`
// only after a fetch AND a build have both succeeded, and which refuses a
// zero-record response outright. Clearing on failure would read to a user as
// "OpenRouter no longer offers anything", on the screen where they choose what
// to spend through. This block adds nothing to that and takes nothing away.
//
// IT IS KEY-GATED CONFIG-ONLY. `getApiKeys()`, never `getEffectiveKey()` — the
// v3.0.13 rule. A provider the user Disconnected in Settings must not have
// background work done on its behalf, and `offerable.openrouter` is itself
// key-gated, so syncing without a saved key would populate state no screen shows.
// The key is read for TRUTHINESS ONLY: OpenRouter's /models endpoint is public
// and unauthenticated, so no credential enters this path.
//
// IT DEFERS TO ANY WRITE IN FLIGHT. A sync REPLACES the catalogue and REBUILDS
// the price and free registries, which mid-ingest changes what `getProviderInfo`
// resolves for the next call and what the queue prices the last one at — the
// reason `POST /openrouter/sync` carries `guardConcurrent`. A boot-time write is
// unlikely (the ingest queue recovers to `paused`, never running) but "unlikely"
// is not a guard, and this is the one place the HTTP guard cannot reach.
//
// IT IS SKIPPED UNDER TEST. `CURATOR_TEST_USER_DATA_DIR` is this repo's "this is
// a test" seam; a suite that merely imports this router must never make an
// unannounced outbound request. Suites drive `maybeAutoSyncOpenRouter` directly
// with an injected fetch instead.
//
// Exported so the policy is testable without a timer and without a network.
export async function maybeAutoSyncOpenRouter(opts = {}) {
  const skip = (reason) => ({ ran: false, reason });
  if (!opts.force && process.env.CURATOR_TEST_USER_DATA_DIR) return skip('test-isolated');
  if (typeof llmModule.openRouterCatalogueNeedsSync !== 'function'
      || typeof llmModule.syncOpenRouterCatalogue !== 'function') {
    return skip('unsupported');
  }
  let saved = '';
  try { saved = getApiKeys().openrouterApiKey || ''; } catch { return skip('config-unreadable'); }
  if (!saved) return skip('no-key');
  // Read through the injected accessor when a suite supplies one, so the
  // deferral can be exercised without standing up a real write.
  const busy = typeof opts.hasActiveWrites === 'function' ? opts.hasActiveWrites : hasActiveWrites;
  try { if (busy()) return skip('writes-active'); } catch { /* treat as idle */ }
  const verdict = llmModule.openRouterCatalogueNeedsSync(
    Number.isFinite(opts.now) ? opts.now : Date.now(),
  );
  if (!verdict.needed) return { ran: false, reason: verdict.reason, ageMs: verdict.ageMs };
  try {
    const result = await llmModule.syncOpenRouterCatalogue({
      ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}),
      ...(opts.timeoutMs ? { timeoutMs: opts.timeoutMs } : {}),
    });
    console.error(`[config] auto-synced the OpenRouter catalogue (${verdict.reason}): ` +
      `${result.admitted} model(s) admitted of ${result.total} published`);
    return { ran: true, reason: verdict.reason, admitted: result.admitted, total: result.total };
  } catch (err) {
    // Deliberately quiet and non-fatal: the previous catalogue is still live and
    // still selectable, and the Sync button in Settings remains the explicit,
    // reportable path. A boot-time toast about a refresh nobody requested would
    // train users to ignore the one that matters.
    console.error(`[config] OpenRouter catalogue auto-sync failed (${verdict.reason}); ` +
      `keeping the existing list: ${err && err.message}`);
    return { ran: false, reason: 'failed', error: err && err.message };
  }
}

// ── THE TRIGGER LIVES IN server.js, NOT AT MODULE SCOPE HERE ────────────────
//
// The first draft fired this from a `setTimeout` at module load, next to the two
// restore blocks above. That was wrong, and the reason is worth keeping: a suite
// that imports this router is NOT booting the app. `test-beta10-fixes.js` pulls
// `classifyNpmError` out of this file and does not isolate its user-data dir, so
// module-scope firing would have made an OFFLINE suite reach the network AND
// persist a catalogue sidecar into the maintainer's real user-data directory.
// The `CURATOR_TEST_USER_DATA_DIR` guard inside the function does not save it —
// that suite never sets the variable.
//
// Binding the trigger to `src/server.js` makes the distinction structural rather
// than a list of suites to remember: only an actual server boot syncs. The env
// guard stays as a second layer for the suites that DO spawn a real server.
// See `src/server.js` for the call.
// The CODE root — package.json + the git checkout the auto-updater operates on.
// Never user data (see src/brain/paths.js).
const PROJECT_ROOT = APP_ROOT;

/**
 * When The Curator is launched via the .app wrapper, AppleScript's `do shell script`
 * starts the node process with a minimal PATH (`/usr/bin:/bin:/usr/sbin:/sbin`).
 * That finds `git` (Xcode CLT at `/usr/bin/git`) but NOT `npm`, which lives next
 * to the node binary in `/usr/local/bin` or `/opt/homebrew/bin`. Every subprocess
 * the updater spawns inherits this bare PATH, so `npm install` fails with
 * "npm: command not found". We prepend the node binary's directory plus the
 * common Homebrew / system prefixes so the child shells can resolve everything.
 *
 * v3.87.0: built per platform by src/brain/subprocess-env.js — the same string
 * as before off Windows; on Windows ';'-joined with the node folder first, no
 * POSIX folders, and the existing `Path` key kept (never a `Path`/`PATH` pair).
 */
const SUBPROCESS_ENV = buildSubprocessEnv();

/**
 * Classify an `npm install` failure into one of a handful of well-known
 * remediation buckets. Returns `{ kind, actionable }` where `actionable`
 * is a user-facing plain-English message with a concrete next step, or
 * `null` when the error doesn't match any known pattern (caller should
 * surface the raw npm output in that case).
 *
 * Exported for unit testing (v3.0.1-beta.10). The classifier itself is
 * a pure function over a string + two SHA strings — no FS, no network,
 * deterministic — so it can be exercised from a stand-alone test
 * script with synthetic npm error strings.
 *
 * Kept narrow on purpose: we only enrich messages we recognise. Unknown
 * errors fall through with `actionable: null` so the user sees the real
 * npm output rather than a wrong-but-confident remediation.
 */
export function classifyNpmError(rawMessage, beforeSha = '', afterSha = '') {
  const msg = (rawMessage || '').toLowerCase();
  if (!msg) return { kind: 'unknown', actionable: null };

  // PATH issue is handled separately by the caller (returns a different
  // shape — partial success rather than failure). Surface it for
  // completeness so test coverage stays explicit. The third form is cmd.exe's
  // (v3.87.0, Windows): "'npm' is not recognized as an internal or external
  // command".
  if (msg.includes('npm: command not found') || msg.includes('npm: not found') ||
      msg.includes("'npm' is not recognized as an internal or external command")) {
    return { kind: 'path', actionable: null };
  }

  const shaSpan = beforeSha && afterSha ? `${beforeSha} → ${afterSha} ` : '';

  // Corrupted npm cache — partial file in ~/.npm/_cacache blocks the
  // rename(2) of the freshly-downloaded tarball. Diagnosed via Cowork
  // troubleshooting on a user's machine that had been force-quit during
  // a previous install. The canonical recovery is `npm cache clean --force`.
  if (msg.includes('eacces') ||
      msg.includes('errno -13') ||
      msg.includes('permission denied') ||
      (msg.includes('rename') && msg.includes('file exists'))) {
    return {
      kind: 'cache-corrupted',
      actionable:
        `Your npm cache appears to be corrupted (EACCES / permission denied during a rename). ` +
        `This is usually the result of a previous install being interrupted. To recover: ` +
        `open Terminal and run ` +
        '`npm cache clean --force`' +
        ` then click Check for Updates again. ` +
        `Files were ${shaSpan ? 'updated to ' + shaSpan : 'updated '}but dependencies didn't install — ` +
        `your existing app keeps working, only the dependency install was blocked.`,
    };
  }

  // Disk-out-of-space.
  if (msg.includes('enospc') || msg.includes('no space left')) {
    return {
      kind: 'disk-full',
      actionable:
        `Disk is full (ENOSPC) — npm couldn't write to disk. Free some space ` +
        `(at least 500 MB to be safe) and click Check for Updates again. ` +
        `Files were ${shaSpan ? 'updated to ' + shaSpan : 'updated '}but dependencies didn't install.`,
    };
  }

  // Network-related — registry timeouts, dropped connections, DNS.
  if (msg.includes('etimedout') ||
      msg.includes('econnreset') ||
      msg.includes('socket hang up') ||
      msg.includes('enotfound') ||
      msg.includes('network')) {
    return {
      kind: 'network',
      actionable:
        `Network error while downloading dependencies (timeout / connection reset / DNS). ` +
        `Check your connection and click Check for Updates again. ` +
        `Files were ${shaSpan ? 'updated to ' + shaSpan : 'updated '}but dependencies didn't install.`,
    };
  }

  // Lockfile in a bad state — happens when a previous npm install was
  // interrupted between the package.json write and the package-lock.json
  // regeneration. Auto-recovers on retry once user clears node_modules.
  if (msg.includes('eintegrity') || msg.includes('lockfile')) {
    return {
      kind: 'lockfile',
      actionable:
        `npm lockfile is in a bad state. To recover: open Terminal, run ` +
        '`rm -rf node_modules package-lock.json && npm install`' +
        ` and then relaunch The Curator. ` +
        `Files were ${shaSpan ? 'updated to ' + shaSpan : 'updated '}but dependencies didn't reinstall.`,
    };
  }

  return { kind: 'unknown', actionable: null };
}

const router = Router();

/**
 * Refuse a config mutation while any wiki write is in flight.
 *
 * ── Why these routes need it ─────────────────────────────────────────────
 *
 * Two config values are read FRESH on every use, by deliberate design, so a
 * mutation lands instantly on an operation that is already half-finished:
 *
 *   • `getDomainsDir()` re-reads .curator-config.json on EVERY call (the
 *     v3.1.0 per-call-resolution invariant, enforced by a source guard), and
 *     `wikiPath()`/`rawPath()` in files.js call it once per page write. Change
 *     the folder mid-ingest and the REMAINING pages of that document are
 *     written under the new root — one source's pages split across two
 *     locations, with an index and log that each describe only half of it.
 *     Nothing is deleted, but recovery is manual and the cause is invisible.
 *
 *   • `getProviderInfo()` runs per LLM call inside `callProvider`, so changing
 *     or clearing the active key mid-run either fails the ingest partway
 *     through or silently finishes it on a DIFFERENT model. Note this includes
 *     plain saves: v3.0.2's last-saved-wins means saving a key also switches
 *     the active provider.
 *
 * A multi-phase ingest takes minutes, and the shipping frontend's busy gate
 * disables only Update / the four sync buttons / delete-domain — the folder
 * picker and the key controls are NOT in that list, so a user wandering into
 * Settings mid-ingest reaches all of this. The 409 is the canonical safety
 * net, exactly as it is for `POST /update` below.
 *
 * Deliberately NOT guarded: `POST /default-domain`. It only selects which
 * domain MCP write tools assume when the user doesn't name one; an in-flight
 * ingest already has an explicit domain, so changing it cannot affect a write
 * that is already running.
 *
 * Predicate is process-wide (`hasActiveWrites`) rather than per-domain, and
 * that is the correct scope, not an over-broad one: none of these routes take
 * a domain, and both mutations are themselves process-global — a new domains
 * root moves EVERY domain, and a provider switch changes EVERY subsequent LLM
 * call. `isDomainActive` would be a category error here.
 *
 * Same middleware shape as sync.js's `guardConcurrent`, and the response is
 * built by the shared `conflictResponse()` so the status, body shape and
 * message style are identical to every other refusal in the app.
 */
function guardConcurrent(action) {
  return (req, res, next) => {
    if (hasActiveWrites()) {
      const { status, body } = conflictResponse(action);
      return res.status(status).json(body);
    }
    next();
  };
}

/** GET /api/config — returns current app configuration
 *
 * `releaseChannel` is the RESOLVED name, never the raw file value: an absent
 * or unrecognised key reads as `stable` here exactly as it does in the update
 * paths, so this endpoint can never disagree with the ref those actually use.
 * Additive — every pre-existing field keeps its name and meaning.
 *
 * `backgroundMode` is resolved the same way and for the same reason: absent or
 * unrecognised reads as `window`, which is what the desktop shell will
 * actually do, so this endpoint cannot tell the Settings screen one thing
 * while the app does another.
 *
 * `backgroundModes` is the list of legal names, shipped BESIDE the value so
 * the Settings control renders whatever this build understands rather than a
 * hardcoded triple. Same discipline as the text-size presets: adding a mode is
 * one edit in one file and can never leave a control offering an option the
 * server would refuse.
 */
router.get('/', (_req, res) => {
  const cfg = getConfig();
  res.json({
    ...cfg,
    // Gate final #4: the knowledge folder in the user's terms ("~/…"), null
    // for a temporary folder — the quiet lines show this, never a temp path.
    domainsPathShort: displayFolderPath(getDomainsDir()),
    defaultDomain: getDefaultDomain(),
    releaseChannel: getReleaseChannel(),
    backgroundMode: getBackgroundMode(),
    backgroundModes: backgroundModeNames(),
  });
});

/**
 * GET /api/config/instances — is another copy of The Curator serving this
 * same knowledge folder?
 *
 * ── Why this is its own endpoint rather than a field on GET /api/config ─────
 *
 * The shell fetches this ONCE per page load, from boot(). It is deliberately
 * NOT a new poll — there is no timer behind it — and it is deliberately not
 * bolted onto an endpoint that already has a pinned contract:
 *
 *   • GET /api/config/ui-state is the only config GET the shell already makes
 *     at load, and scripts/test-ui-state.js compares its field set against
 *     UI_STATE_SPEC field for field. An extra field there is a red suite and,
 *     worse, a second meaning inside a contract whose whole subject is four
 *     durable preferences.
 *   • GET /api/config (directly above) is read by the Settings view on demand,
 *     not at boot, so a field there would never reach a user who never opens
 *     Settings — which is every user this banner exists for.
 *
 * ── Cost ────────────────────────────────────────────────────────────────────
 *
 * One readdir of a directory that holds one small JSON file per live process
 * (realistically 1-2), plus a `kill(pid, 0)` per file. No network, no LLM, no
 * wiki read. Safe on a load path.
 *
 * ── Wire shape is an explicit allow-list ────────────────────────────────────
 *
 * Never a spread of the stored record (the v3.3.0 toWire() rule). `kind` is a
 * fixed internal vocabulary and `port`/`pid` are numbers; the array is capped
 * and the honest total rides alongside so a cap can never be mistaken for a
 * measurement (v3.17.0's rule).
 *
 * `pid` IS reported. This is a loopback-only, single-user app and the pid is
 * the one thing that lets a user actually find and quit the other copy.
 *
 * Never 500s: a registry that cannot be read is "we could not find out",
 * reported as `ok: false` with an empty list, because a detection endpoint
 * that throws would make the shell's banner logic the thing that breaks.
 */
export const MAX_LISTED_INSTANCES = 10;

router.get('/instances', async (_req, res) => {
  try {
    const domainsDir = getDomainsDir();
    const all = await listOtherInstances(domainsDir);
    res.json({
      ok: true,
      domainsPath: domainsDir,
      othersTotal: all.length,
      others: all.slice(0, MAX_LISTED_INSTANCES).map(o => ({
        pid: Number.isFinite(o.pid) ? o.pid : null,
        port: Number.isFinite(o.port) ? o.port : null,
        kind: typeof o.kind === 'string' ? o.kind.slice(0, 60) : 'another Curator',
        startedAt: Number.isFinite(o.startedAt) ? o.startedAt : null,
      })),
    });
  } catch (err) {
    res.json({
      ok: false,
      others: [],
      othersTotal: 0,
      error: err && err.message ? String(err.message).slice(0, 200) : 'unknown',
    });
  }
});

/**
 * POST /api/config/background-mode — set the app's background/menubar mode.
 * Body: { backgroundMode: 'window' | 'tray' | 'tray-only' }
 *
 * ── DELIBERATELY NOT BEHIND guardConcurrent ────────────────────────────────
 * Following POST /ui-state directly above, and for the same reason rather than
 * by symmetry. The routes in this file that guard do so because they change
 * something an in-flight ingest, sync or update could be READING mid-run —
 * `getDomainsDir()` and `getProviderInfo()` both resolve fresh per call, so a
 * change landing mid-ingest splits a document across two roots or finishes it
 * on a different model.
 *
 * Nothing on any write path reads `backgroundMode`. Its only consumer is the
 * desktop shell, which reads it once before it creates the tray or the window
 * and again when the user flips it. A 409 here would fire precisely while a
 * long ingest is running — i.e. it would refuse to let the user turn off a
 * menu bar icon because the app is busy doing something the icon has no
 * bearing on.
 *
 * Not registered as a write with the write-registry, for the same reason: it
 * would make a Settings save or a Sync refuse while a preference is recorded.
 *
 * ── WHAT BOUNDS THE WRITE ──────────────────────────────────────────────────
 * `setBackgroundMode()`'s allow-list. The value lands in `.curator-config.json`,
 * which holds the user's API keys, so the endpoint accepts three literal
 * strings and refuses everything else — no attacker-chosen string can reach
 * that file through here. Mutating requests also pass server.js's
 * cross-origin guard.
 *
 * A refused value is a 400 that NAMES the legal set, and the body still
 * carries the mode still in force — so a client that renders the response
 * shows the truth even if it ignores the status.
 */
router.post('/background-mode', (req, res) => {
  try {
    const requested = (req.body && typeof req.body === 'object' && !Array.isArray(req.body))
      ? req.body.backgroundMode
      : undefined;
    const result = setBackgroundMode(requested);
    if (!result.ok) {
      return res.status(400).json({
        error: `Unknown background mode. Expected one of: ${backgroundModeNames().join(', ')}.`,
        reason: result.reason,
        backgroundMode: result.mode,
        backgroundModes: backgroundModeNames(),
      });
    }
    res.json({ ok: true, backgroundMode: result.mode, backgroundModes: backgroundModeNames() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/config/default-domain — returns { defaultDomain, domains[] }.
 * Used by the Settings UI to render the dropdown of available domains.
 */
router.get('/default-domain', async (_req, res) => {
  try {
    const domains = await listDomains();
    // v3.76.0: each domain's recorded identity slot, for Settings' dots.
    res.json({ defaultDomain: getDefaultDomain(), domains, identity: await identityMap(domains) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/config/default-domain — set or clear the default domain.
 * Body: { defaultDomain: <slug> | null | "" }
 * The default domain is the wiki MCP write tools (compile_to_wiki, etc.) use
 * when the user says "my wiki" without specifying which one.
 */
router.post('/default-domain', async (req, res) => {
  try {
    const requested = (req.body && typeof req.body.defaultDomain === 'string')
      ? req.body.defaultDomain.trim()
      : null;
    if (requested) {
      // Validate that it's a real domain — refuse silently-broken state
      const domains = await listDomains();
      if (!domains.includes(requested)) {
        return res.status(400).json({ error: `Unknown domain: ${requested}` });
      }
    }
    setDefaultDomain(requested || null);
    res.json({ ok: true, defaultDomain: getDefaultDomain() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Durable UI state (v3.28.0) ──────────────────────────────────────────────
//
// The four pieces of /next state whose loss is a correctness or trust failure
// rather than a per-device inconvenience. See src/brain/config.js's UI_STATE
// section for the triage and for why they live in .curator-config.json.
//
// DELIBERATELY NOT BEHIND guardConcurrent. Every other POST in this file
// guards, and the reason those do is that they change something an in-flight
// ingest, sync or update could be reading. These four fields are read by
// nothing on any write path — they exist only so a browser can remember what
// the user has already been told. A 409 here would fire precisely when the
// user is mid-ingest and the app is trying to record that they dismissed a
// panel, which re-creates the very "the app forgot me" symptom the endpoint
// exists to prevent. The same reasoning src/routes/ingest.js records for
// GET /api/ingest/activity, applied to the write side and stated rather than
// inherited.
//
// It is also NOT registered as a write with the write-registry, for the same
// reason: registering makes a Settings save or a Sync refuse while a dismissal
// is being recorded, which is a much worse trade than the one it buys.
//
// Mutating requests already pass through server.js's cross-origin guard, and
// setUiState()'s allow-list is what stops anything reaching the credential
// file that is not one of five literal strings.

/** GET /api/config/ui-state — the durable UI state, every field always present. */
router.get('/ui-state', (_req, res) => {
  try {
    // `setup` (the Setup release): Setup's own choices, beside `ui` so the
    // literal ui.* table (and its client mirror) is unchanged.
    res.json({ ok: true, ui: getUiState(), setup: getSetupState() });
  } catch (err) {
    // Never 500 on a read the client uses to decide whether to re-ask for a
    // consent: an error body with no `ui` makes every consumer fall back to
    // its own documented fail-safe direction, which is the point.
    res.status(200).json({ ok: false, error: err.message });
  }
});

/**
 * POST /api/config/ui-state — record durable UI state.
 * Body: a partial map of { field: <literal> }. Unknown fields and values
 * outside the allow-list are refused and NAMED in the response; a recorded
 * consent or provenance verdict is never overwritten.
 */
router.post('/ui-state', (req, res) => {
  try {
    const patch = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? { ...req.body } : {};
    // `setup: {dismissed?, agentsOnly?, messaging?}` — validated by its own
    // allow-list (setSetupState), never stored as free JSON.
    let setupRefused = [];
    if (Object.hasOwn(patch, 'setup')) {
      setupRefused = setSetupState(patch.setup).refused;
      delete patch.setup;
    }
    const { state, refused } = setUiState(patch);
    res.json({ ok: true, ui: state, setup: getSetupState(), refused: refused.concat(setupRefused) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── UI detail: the app-wide Pro switch (v4.2) ──────────────────────────────
//
//   GET  /api/config/ui-detail → 200 {"uiDetail":"simple"|"pro"}. NEVER fails:
//        a damaged or missing settings file reads as "simple".
//   POST /api/config/ui-detail, body EXACTLY {"uiDetail":"simple"|"pro"}
//        → 200 {"uiDetail":…} | 400 {"code":"invalid-ui-detail"}
//        | 409 {"code":"config_unreadable"} when the settings file is damaged.
//
// Not behind guardConcurrent, for /ui-state's reason: nothing on any write
// path reads it, and a 409 while an ingest runs would refuse a preference for
// no reason. The cross-origin and Host guards in server.js apply to it, as to
// every mutating /api route. The strict body is what bounds the write into the
// file that holds the API keys: one key, two literal values.
router.get('/ui-detail', (_req, res) => {
  let uiDetail = 'simple';
  try { uiDetail = getUiDetail() === 'pro' ? 'pro' : 'simple'; } catch { uiDetail = 'simple'; }
  res.status(200).json({ uiDetail });
});

router.post('/ui-detail', (req, res) => {
  const b = req.body;
  const v = (b && typeof b === 'object' && !Array.isArray(b)
    && Object.keys(b).length === 1 && Object.prototype.hasOwnProperty.call(b, 'uiDetail'))
    ? b.uiDetail : undefined;
  if (v !== 'simple' && v !== 'pro') {
    return res.status(400).json({ code: 'invalid-ui-detail',
      error: 'The request body must be exactly {"uiDetail":"simple"} or {"uiDetail":"pro"}.' });
  }
  try {
    const r = setUiDetail(v);
    if (!r.ok) return res.status(400).json({ code: 'invalid-ui-detail', error: 'Unknown value.' });
    return res.status(200).json({ uiDetail: r.uiDetail });
  } catch (err) {
    if (err && err.code === 'config_unreadable') {
      return res.status(409).json({ ok: false, code: 'config_unreadable', error: scrubPaths(err.message || '') });
    }
    return res.status(500).json({ error: scrubPaths((err && err.message) || 'The setting could not be saved.') });
  }
});

// ── The Setup panel's width (A33, v4.17.1) ─────────────────────────────────
//
//   GET  /api/config/setup-dock → 200 {"setupDock":"normal"|"wide"}. NEVER fails:
//        a damaged or missing settings file reads as "normal".
//   POST /api/config/setup-dock, body EXACTLY {"setupDock":"normal"|"wide"}
//        → 200 {"setupDock":…} | 400 {"code":"invalid-setup-dock"}
//        | 409 {"code":"config_unreadable"} when the settings file is damaged.
//
// This computer only (.curator-config.json), the ui-detail pattern: not behind
// guardConcurrent (nothing on a write path reads it); the cross-origin and Host
// guards in server.js apply; the strict body bounds the write to one key, two
// literal values.
router.get('/setup-dock', (_req, res) => {
  let setupDock = 'normal';
  try { setupDock = getSetupDock() === 'wide' ? 'wide' : 'normal'; } catch { setupDock = 'normal'; }
  res.status(200).json({ setupDock });
});

router.post('/setup-dock', (req, res) => {
  const b = req.body;
  const v = (b && typeof b === 'object' && !Array.isArray(b)
    && Object.keys(b).length === 1 && Object.prototype.hasOwnProperty.call(b, 'setupDock'))
    ? b.setupDock : undefined;
  if (v !== 'normal' && v !== 'wide') {
    return res.status(400).json({ code: 'invalid-setup-dock',
      error: 'The request body must be exactly {"setupDock":"normal"} or {"setupDock":"wide"}.' });
  }
  try {
    const r = setSetupDock(v);
    if (!r.ok) return res.status(400).json({ code: 'invalid-setup-dock', error: 'Unknown value.' });
    return res.status(200).json({ setupDock: r.setupDock });
  } catch (err) {
    if (err && err.code === 'config_unreadable') {
      return res.status(409).json({ ok: false, code: 'config_unreadable', error: scrubPaths(err.message || '') });
    }
    return res.status(500).json({ error: scrubPaths((err && err.message) || 'The setting could not be saved.') });
  }
});

// ── The map beside Ask (Constellation, 2026-12-05) ─────────────────────────
//
//   GET  /api/config/constellation → 200 {"mode","mapOpen","tier","layers"}. NEVER fails:
//        a damaged or missing settings file reads as the defaults
//        {"mode":"auto","mapOpen":false,"tier":null,"layers":null}.
//   POST /api/config/constellation, body a NON-EMPTY subset of
//        {"mode":"auto"|"full"|"light"|"off", "mapOpen":bool, "tier":"full"|"light"|"still"|null,
//         "layers": LayersState|null}  (CN-25: config.js validateLayersState; unknown
//        layer keys dropped, a missing or mistyped one refused; Amendment 7's four
//        page-type keys summaries/entities/concepts/others are OPTIONAL booleans,
//        absent = on, kept only when present)
//        → 200 {settings} | 400 {"code":"invalid-constellation-setting"}
//        | 409 {"code":"config_unreadable"} when the settings file is damaged.
//
// This computer only (.curator-config.json), the ui-detail pattern: not behind
// guardConcurrent (no write path of the wiki reads it). `mode: "off"` also stops
// a running layout worker at once (constellation-jobs.js); the scheduler then
// starts none, and writes no cache, until the mode changes.
router.get('/constellation', (_req, res) => {
  let s;
  try { s = getConstellationSettings(); } catch { s = { mode: 'auto', mapOpen: false, tier: null, layers: null }; }
  res.status(200).json({ mode: s.mode, mapOpen: s.mapOpen, tier: s.tier, layers: s.layers || null });
});

router.post('/constellation', (req, res) => {
  if (!validateConstellationPatch(req.body)) {
    return res.status(400).json({ code: 'invalid-constellation-setting',
      error: 'Send one or more of mode (auto, full, light, off), mapOpen (true or false), tier (full, light, still or null) and layers (the layers that are on, or null).' });
  }
  try {
    const r = setConstellationSettings(req.body);
    if (!r.ok) return res.status(400).json({ code: 'invalid-constellation-setting', error: 'Unknown value.' });
    if (r.settings.mode === 'off') stopConstellationWorker('off');
    return res.status(200).json({ mode: r.settings.mode, mapOpen: r.settings.mapOpen, tier: r.settings.tier, layers: r.settings.layers || null });
  } catch (err) {
    if (err && err.code === 'config_unreadable') {
      return res.status(409).json({ ok: false, code: 'config_unreadable', error: scrubPaths(err.message || '') });
    }
    return res.status(500).json({ error: scrubPaths((err && err.message) || 'The setting could not be saved.') });
  }
});

// ── Retired models (2026-10-08)─────────────────────────────────────────────
//
// GET returns the retirement map (old id → successor) so the browser can move
// the chat composer's remembered pick forward (localStorage
// `curator-next-chat-model` — only the browser can read it), plus the
// undismissed notes the server recorded when it moved a stored BUILD pick
// forward at start (llm.js migrateRetiredModelSelections). POST …/dismiss
// clears those notes so the one-time note is never shown again. Not behind
// guardConcurrent, for the ui-state routes' reason: nothing on a write path
// reads the notes. The cross-origin guard in server.js covers the POST.
function retiredModelMap() {
  const retired = {};
  try {
    const map = llmModule.RETIRED_MODELS || {};
    for (const id of Object.keys(map)) {
      const r = map[id];
      const to = typeof llmModule.retiredModelSuccessor === 'function'
        ? llmModule.retiredModelSuccessor(r.provider, id) : null;
      if (!to) continue;
      retired[id] = {
        provider: r.provider, successor: to, retiredOn: r.retiredOn,
        chatNote: llmModule.retirementNoteText(id, to, 'chat'),
      };
    }
  } catch { /* an empty map migrates nothing — the safe direction */ }
  return retired;
}

router.get('/model-retirement', (_req, res) => {
  try {
    res.json({ ok: true, retired: retiredModelMap(), notes: getModelMigrationNotes() });
  } catch (err) {
    res.status(200).json({ ok: false, error: err.message });
  }
});

router.post('/model-retirement/dismiss', (_req, res) => {
  try {
    dismissModelMigrationNotes();
    res.json({ ok: true, notes: getModelMigrationNotes() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── The context window and the harness estimate (v3.70.0) ──────────────────
//
// Two install-wide numbers the Context view's window meter and the menubar
// widget are drawn against (src/brain/config.js's CONTEXT WINDOW block holds
// the rules). NOT behind guardConcurrent, for the ui-state routes' reason:
// nothing on any write path reads them, and a 409 while an ingest runs would
// make the meter forget a choice the owner just made. The cross-origin guard
// in server.js covers the PUT like every mutating request; the store's
// allow-list of integers is what keeps any request string out of the file.
const CONTEXT_WINDOW_STATUS = new Map([
  ['unexpected_fields', 400], ['nothing_to_change', 400], ['invalid_context_window', 400],
  ['invalid_harness_estimate', 400], ['harness_exceeds_window', 409], ['config_unreadable', 409],
]);
const CONTEXT_WINDOW_PROSE = {
  unexpected_fields: 'This route accepts only `contextWindowTokens` and `harnessEstimateTokens`.',
  nothing_to_change: 'Send `contextWindowTokens`, `harnessEstimateTokens`, or both.',
  invalid_context_window: 'The window is a whole number of tokens from the allowed range (200K, 400K, 1M, or a custom size), or null for the default.',
  invalid_harness_estimate: 'The harness estimate is a whole number of tokens from 0 up to the window, or null for Not set.',
  harness_exceeds_window: 'The harness estimate is larger than that window. Lower or clear the estimate in the same change.',
  config_unreadable: 'The settings file could not be read, so nothing was written to it.',
};

/** GET /api/config/context-window — {ok, settings}; every field always present. */
router.get('/context-window', (_req, res) => {
  try {
    res.json({ ok: true, settings: getContextWindowSettings() });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/** PUT /api/config/context-window — body `{contextWindowTokens?, harnessEstimateTokens?}`. */
router.put('/context-window', (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : null;
    const out = setContextWindowSettings(body);
    if (!out.ok) {
      return res.status(CONTEXT_WINDOW_STATUS.get(out.reason) || 400).json({
        ok: false, reason: out.reason, ...(out.field ? { field: out.field } : {}),
        ...(out.fields ? { fields: out.fields } : {}),
        error: CONTEXT_WINDOW_PROSE[out.reason] || 'Refused.', settings: out.settings,
      });
    }
    res.json({ ok: true, settings: out.settings });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── The ONE way a route changes the knowledge folder (v4.1.2) ───────────────
//
// Both folder routes below (the typed path and the picker) apply a folder
// through this `setDomainsDir`, which shadows the config.js setter on purpose:
// the handlers name `setDomainsDir` as their default, and their test seam
// (`deps.setDomainsDir`) replaces exactly this function. Two rules, both
// checked immediately before the write:
//
//   1. NOT WHILE SYNC IS CONNECTED (audit O1, critical). Sync's git binds its
//      work tree to the current folder, so after a change the next Sync
//      committed the new folder as the whole wiki and pushed the removal of
//      every domain the old folder held. REFUSED rather than handled, and the
//      choice is argued: moving Sync to the new folder automatically would
//      have to decide, unseen, whether the new folder replaces the backup,
//      joins it or is a mistake. Refusing changes nothing and loses nothing,
//      and Disconnect then Connect sends the move through the connect screen,
//      which shows what each choice would replace before anything happens
//      (Merge keeps both). Choosing the folder that is already set is allowed:
//      it changes nothing. So is choosing the folder Sync RECORDED
//      (`curator.workTree`, candidate audit N2): when the folder changed some
//      other way (a "Start fresh" on a damaged settings file, a change made
//      before v4.1.2, a hand edit), Sync refuses `folder-changed` and tells the
//      person to set the folder back; this is what lets them. The floor under
//      this (any other way the folder changes) is in sync.js,
//      assertSyncedFolderUnchanged().
//   2. THE TYPED PATH'S RULES, ON EVERY PLATFORM (audit O4). The picker used
//      to apply only Windows' checks, so on macOS and Linux it accepted the
//      app's own code folder that the typed path refuses.
//
// A refusal is thrown with `folderRefusal = {status, body}` and answered by
// the handler; 400 with a `reason`, never `cancelled` (the frontends read that
// first) and never 409 (the Domains view titles a 409 "Something is still
// writing").
const SYNC_CONNECTED_FOLDER_MESSAGE =
  'Backup is connected to your current knowledge folder, so the folder can\u2019t be changed while it is: ' +
  'the next backup would remove that folder\u2019s pages from GitHub. Nothing was changed. To use another ' +
  'folder, open Backup and choose Disconnect, change the folder, then connect Backup again.';
// When the current folder is already not the one Sync backs up, the sentence
// above would be untrue: say what IS allowed.
const SYNC_ELSEWHERE_FOLDER_MESSAGE =
  'Backup is connected to the knowledge folder you had before, so while it is connected the folder can ' +
  'only be set back to that one. Nothing was changed. To use another folder, open Backup and choose ' +
  'Disconnect, change the folder, then connect Backup again.';
// No record yet (an install that has not synced since v4.1.2; v4.2.1 audit
// M2): which folder Sync backs up is not known, so neither sentence above is.
const SYNC_UNRECORDED_FOLDER_MESSAGE =
  'Backup is connected, and it has not yet recorded which knowledge folder it backs up on this computer, ' +
  'so while it is connected the folder can only be set to one that holds every file Backup backs up. ' +
  'Nothing was changed. To use another folder, open Backup and choose Disconnect, change the folder, ' +
  'then connect Backup again.';
const syncConnectedMessage = () => (syncFolderUnrecorded() ? SYNC_UNRECORDED_FOLDER_MESSAGE
  : syncFolderIsElsewhere() ? SYNC_ELSEWHERE_FOLDER_MESSAGE : SYNC_CONNECTED_FOLDER_MESSAGE);

function folderRefusalError(status, body) {
  const err = new Error(body.error);
  err.folderRefusal = { status, body };
  return err;
}

function sameFolderPath(a, b) {
  const norm = (p) => {
    let r = path.resolve(String(p || ''));
    try { r = realpathSync.native(r); } catch { /* keep the resolved path */ }
    r = r.replace(/[\\/]+$/, '') || r;
    return process.platform === 'win32' ? r.toLowerCase() : r;
  };
  return norm(a) === norm(b);
}

/** Refused while Sync is connected unless `next` is the folder already set, or the one Sync recorded. */
function syncConnectedRefusal(next) {
  if (!isSyncConnected()) return null;
  if (typeof next === 'string' && next && sameFolderPath(next, getDomainsDir())) return null;
  if (isTrackedSyncFolder(next)) return null;
  return { ok: false, reason: 'sync-connected', error: syncConnectedMessage() };
}

function setDomainsDir(next) {
  const syncRefused = syncConnectedRefusal(next);
  if (syncRefused) throw folderRefusalError(400, syncRefused);
  const checked = validateKnowledgeFolderPath(next);
  if (!checked.ok) {
    throw folderRefusalError(400, { ok: false, reason: checked.reason, error: checked.error, ...(checked.code ? { code: checked.code } : {}) });
  }
  writeDomainsDirSetting(next);
}

/**
 * Before the picker opens: no dialog for a change that would be refused. In
 * the 'folder-changed' state the dialog opens, because one answer (the folder
 * Sync recorded) is accepted; setDomainsDir() above refuses any other.
 */
export function refuseFolderChangeWhileSyncConnected(_req, res, next) {
  if (isSyncConnected() && !syncFolderIsElsewhere()) {
    return res.status(400).json({ ok: false, reason: 'sync-connected', error: syncConnectedMessage() });
  }
  next();
}

/**
 * POST /api/config/domains-path — set a new domains folder path.
 *
 * v3.87.1: this is now ALSO the typed-path fallback beside the folder picker
 * (Domains → "Paste the folder's full path"), so the path is whatever a person
 * pasted. It goes through `validateKnowledgeFolderPath` first — absolute,
 * normalised, exists, a directory, listable, not inside the app's own code
 * folders — and the NORMALISED path is what is applied and returned. The
 * refusal keeps the route's `{error}` field (every caller reads it) and adds
 * a `reason`. Guarded by guardConcurrent like pick-folder; Origin/Host are
 * guarded app-wide (src/server.js). `deps` is the test seam, null in production.
 */
export function domainsPathHandler(req, res, deps = null) {
  const newPath = req && req.body ? req.body.path : undefined;
  if (!newPath || typeof newPath !== 'string' || !newPath.trim()) {
    return res.status(400).json({ error: 'path is required' });
  }
  const checked = validateKnowledgeFolderPath(newPath, (deps && deps.validate) || {});
  if (!checked.ok) {
    // `code` exists only on Windows' own refusals (src/brain/folder-access.js).
    return res.status(400).json({ ok: false, reason: checked.reason, error: checked.error, ...(checked.code ? { code: checked.code } : {}) });
  }
  try {
    ((deps && deps.setDomainsDir) || setDomainsDir)(checked.path);
    res.json({ ok: true, domainsPath: checked.path, ...(checked.warnings ? { warnings: checked.warnings } : {}) });
  } catch (err) {
    if (err && err.folderRefusal) return res.status(err.folderRefusal.status).json(err.folderRefusal.body);
    res.status(500).json({ error: err.message });
  }
}
router.post('/domains-path', guardConcurrent('change the knowledge folder'), (req, res) => domainsPathHandler(req, res));

/**
 * POST /api/config/pick-folder — ask the user for their knowledge folder.
 *
 * Guarded because this route does NOT merely return a path for the client to
 * submit to /domains-path — it calls setDomainsDir() itself (below), so it is
 * a mutation in its own right and needs the same protection.
 *
 * ── FORKED on `folderPickerStyle` (see src/brain/install-mode.js) ───────────
 *
 * REPO ARM ('osascript') — byte-identical to every version that has shipped.
 * `osascript … choose folder` on the server's own machine. On win32 (v3.87.1)
 * the repo arm shows Windows' own FolderBrowserDialog instead
 * (src/brain/win-folder-dialog.js); its folder goes through the same accept().
 *
 * BUNDLE ARM ('native-dialog') — the desktop shell's `pickFolder` hook, from
 * `src/brain/desktop-host.js`. The route can reach Electron's own dialog
 * because `desktop/main.js` imports `src/server.js` INTO THE ELECTRON MAIN
 * PROCESS — one realm, no child, no IPC — which is the fact that makes this a
 * branch rather than a refusal. Read that module's header before changing it.
 *
 * WHY THE BUNDLE ARM DOES NOT KEEP osascript AS A FALLBACK, which is the whole
 * point of forking rather than adding a try/catch: under the hardened runtime
 * notarization requires, a missing `NS*FolderUsageDescription` does not deny
 * the read, it KILLS THE PROCESS. There is no error to catch and fall back
 * from — the app is simply gone, mid-first-run, on the one action an existing
 * user must complete to see a wiki they already have. A refusal that names the
 * typed-path route is recoverable; a dead process is not.
 *
 * ── WHAT BOTH ARMS SHARE, and why that is structural ───────────────────────
 *
 * Everything after a path comes back — existence, the concurrency re-check,
 * the mutation, the response shape — lives in ONE closure below, so the bundle
 * arm cannot acquire a different set of post-pick rules by being written
 * separately. The hook's whole contract is "return a path or null"; it
 * validates nothing and decides nothing.
 *
 * `deps` is the test-only seam: null in production. It is the only way an
 * offline suite can drive this handler without opening a real Finder dialog
 * on the developer's screen or repointing their real knowledge folder.
 */
export async function pickFolderHandler(_req, res, deps = null) {
  const caps = (deps && deps.caps) || getCapabilities();
  const execAsync = (deps && deps.execAsync) || defaultExec;
  const pathExists = (deps && deps.existsSync) || existsSync;
  const busy = (deps && deps.hasActiveWrites) || hasActiveWrites;
  const applyDomainsDir = (deps && deps.setDomainsDir) || setDomainsDir;
  const pickHook = (deps && Object.hasOwn(deps, 'pickFolderHook'))
    ? deps.pickFolderHook
    : getDesktopHook('pickFolder');

  // The ONE set of post-pick rules. Shared by both arms — see the docblock.
  // On Windows (the browser install's PowerShell dialog AND the Windows app's
  // Electron dialog) a picked folder also goes through the typed path's
  // validation, whose Windows rules (src/brain/folder-access.js) a dialog can
  // reach as easily as a keyboard: the program folder, a whole drive, a
  // reserved name, a folder Windows will not let the app write to.
  const onWindows = ((deps && deps.platform) || process.platform) === 'win32';
  const accept = (picked) => {
    let warnings = null;
    if (picked && onWindows) {
      const checked = validateKnowledgeFolderPath(picked, {
        ...((deps && deps.validate) || {}),
        platform: 'win32',
        ...(deps && deps.existsSync ? { existsSync: deps.existsSync } : {}),
      });
      if (!checked.ok) {
        // Never `cancelled` (the frontend reads that first).
        return res.status(400).json({ ok: false, reason: checked.reason, error: checked.error, ...(checked.code ? { code: checked.code } : {}) });
      }
      picked = checked.path;
      warnings = checked.warnings || null;
    }
    if (picked) {
      if (!pathExists(picked)) {
        return res.status(400).json({ error: `Folder does not exist: ${picked}` });
      }
      // Re-check immediately before the mutation. The middleware above only
      // proves the state at the moment the dialog OPENED, and this dialog
      // blocks for up to 60 s — long enough for the batch-ingest queue to pick
      // up its next item, or for a second tab to start an ingest, while the
      // user is still browsing for a folder. Deliberately NOT merged into the
      // `cancelled` branch: the shipping frontend checks `data.cancelled`
      // BEFORE `res.ok`, so a refusal must never carry that field.
      if (busy()) {
        const { status, body } = conflictResponse('change the knowledge folder');
        return res.status(status).json(body);
      }
      // The typed path's rules and the Sync rule (see setDomainsDir above).
      try {
        applyDomainsDir(picked);
      } catch (err) {
        if (err && err.folderRefusal) return res.status(err.folderRefusal.status).json(err.folderRefusal.body);
        throw err;
      }
      res.json(warnings ? { ok: true, path: picked, warnings } : { ok: true, path: picked });
    } else {
      res.json({ cancelled: true });
    }
  };

  if (caps.folderPickerStyle === 'native-dialog') {
    if (typeof pickHook !== 'function') {
      // NOT a fallback to osascript — see the docblock. The hint names the
      // route that has always existed and needs no dialog at all, so the
      // user's first-run task is still completable.
      const { status, body } = capabilityRefusal('folderPickerStyle', 'open a folder picker', {
        folderPickerStyle: caps.folderPickerStyle,
        hint: 'Type or paste the full path to your knowledge folder instead — ' +
              'Settings › Knowledge folder accepts one directly.',
      });
      return res.status(status).json(body);
    }
    let picked;
    try {
      picked = await pickHook({ prompt: 'Select your knowledge folder:' });
    } catch (err) {
      // Deliberately NOT routed through the osascript classifier below: an
      // exit code and an AppleScript -128 mean nothing here, and reading a
      // shell error's vocabulary onto a native dialog is exactly the
      // mis-reporting that classifier exists to stop.
      return res.status(500).json({
        error: (err && err.message) || 'The folder picker failed.',
        hint: 'The Curator asked the desktop app to show a folder chooser and it ' +
              'reported an error. You can type or paste the full path instead.',
      });
    }
    // A hook that returns null/'' cancelled. Anything else is a path, and goes
    // through exactly the same rules the osascript arm's output does.
    return accept(typeof picked === 'string' ? picked.trim() : '');
  }

  // v3.87.1: a repo install on Windows (the one-line installer) has no
  // osascript, so it shows Windows' own folder dialog through PowerShell
  // (src/brain/win-folder-dialog.js — absolute powershell.exe, execFile, no
  // shell, a TopMost owner so the dialog is not hidden behind the browser).
  // A chosen folder goes through `accept()`, the same post-pick rules as the
  // macOS arm. Never `cancelled` on a failure: the frontend reads that first.
  if (((deps && deps.platform) || process.platform) === 'win32') {
    const winPick = (deps && deps.pickFolderWin32) || pickFolderWin32;
    const got = await winPick({ prompt: 'Select your knowledge folder:' });
    if (got && got.kind === 'picked') return accept(String(got.path || '').trim());
    if (got && got.kind === 'cancelled') return res.json({ cancelled: true });
    return res.status(got && got.kind === 'unavailable' ? 501 : 500).json({
      ok: false,
      reason: got && got.kind === 'unavailable' ? 'no-dialog' : 'failed',
      error: (got && got.message) || 'The folder dialog failed.',
      hint: 'Paste the folder\'s full path instead (File Explorer\'s address bar shows it).',
    });
  }

  // v3.89.1: Linux shows the desktop's own folder dialog (zenity, kdialog or
  // yad — src/brain/linux-folder-dialog.js). No tool or no display is the
  // `no-dialog` FACT (501); the macOS hint below is never shown off darwin.
  if (((deps && deps.platform) || process.platform) === 'linux') {
    const linuxPick = (deps && deps.pickFolderLinux) || pickFolderLinux;
    const got = await linuxPick({ prompt: 'Select your knowledge folder:' });
    if (got && got.kind === 'picked') return accept(String(got.path || '').trim());
    if (got && got.kind === 'cancelled') return res.json({ cancelled: true });
    const none = !got || got.kind === 'unavailable';
    return res.status(none ? 501 : 500).json({
      ok: false,
      reason: none ? 'no-dialog' : 'failed',
      error: none ? LINUX_NO_DIALOG_MESSAGE : (got.message || 'The folder dialog failed.'),
      hint: 'Paste the folder\'s full path instead.',
    });
  }

  try {
    const { stdout } = await execAsync(
      `osascript -e 'POSIX path of (choose folder with prompt "Select your knowledge folder:")'`,
      { timeout: 60000, env: SUBPROCESS_ENV }
    );
    const picked = stdout.trim();
    accept(picked);
  } catch (err) {
    // A REAL cancel is AppleScript error -128. `osascript` exits 1 on ANY
    // script error, so treating a bare exit-1 as Cancel reports a PERMISSION
    // FAILURE as "the user changed their mind" — the hardest thing to diagnose
    // from a support conversation, and it lands on the one action an existing
    // user must complete on their first screen: pointing the app at their
    // knowledge folder. Under a hardened runtime (which notarization requires)
    // this becomes likely rather than theoretical: a TCC refusal, a missing
    // NSDesktopFolderUsageDescription, or a denied automation prompt all exit 1.
    //
    // So: -128 is a cancel, a timeout is a cancel (the dialog was left open),
    // and an exit-1 carrying any OTHER stderr is an ERROR the user gets to see.
    const stderr = String(err.stderr || '');
    const userCancelled = stderr.includes('-128') || err.killed === true;
    if (userCancelled) {
      res.json({ cancelled: true });
    } else if (err.code === 1 && !stderr.trim()) {
      // Exit 1 with nothing on stderr: no evidence either way. Treat as a
      // cancel rather than inventing an error message, but say which it was.
      res.json({ cancelled: true, inferred: true });
    } else {
      res.status(500).json({
        error: stderr.trim() || err.message,
        hint: 'The folder picker could not run. If The Curator was recently ' +
              'installed or moved, macOS may be blocking folder access — check ' +
              'System Settings > Privacy & Security > Files and Folders.',
      });
    }
  }
}

// Registered by reference and with NO deps — the seam is null in production.
router.post('/pick-folder', guardConcurrent('change the knowledge folder'), refuseFolderChangeWhileSyncConnected,
  (req, res) => pickFolderHandler(req, res));

/**
 * POST /api/config/pick-path — SHOW a folder picker and say what was picked.
 *
 * ── WHY THIS IS NOT `pick-folder` WITH A FLAG (v3.61.1) ──────────────────
 * `pick-folder` above does not merely ASK — its own docblock calls the code
 * after the dialog "the ONE set of post-pick rules", and those rules end in
 * `setDomainsDir()`. It is a mutation of the one setting that decides where
 * every domain, wiki and project in the app lives. The Foundations chooser
 * needs the opposite thing: a folder name to put in a text field, with the
 * knowledge base left exactly where it is. Adding a `mutate: false` parameter
 * to that handler would put "and sometimes it does not repoint your whole
 * knowledge base" inside a route whose every existing caller depends on the
 * mutation, one boolean away from the worst silent outcome this app has.
 *
 * So this route is DELIBERATELY the smaller thing, and the smallness is the
 * feature: it opens a dialog, it reads back a string, it returns it. It calls
 * no setter, takes no write lock and needs no `guardConcurrent` — there is
 * nothing for a concurrent write to conflict with, and the existence check
 * `pick-folder` runs before mutating is not this route's business either (the
 * caller is going to hand the path to `/repo-scan`, which resolves it through
 * `realpath` and answers `repo-unreachable` on its own terms).
 *
 * ── THE PROMPT IS A KEY, NEVER THE CLIENT'S TEXT ─────────────────────────
 * The repo arm builds a shell command string, so a client-supplied prompt
 * would be interpolated into `osascript -e '…'` — the one shape this app
 * refuses everywhere (`/api/mcp/reveal-config` uses `execFile` for exactly
 * this reason). `prompt` is therefore a KEY into a frozen table of literals
 * written here, and an unknown key takes the default rather than being
 * refused: the worst outcome of a stale client sending an unknown key should
 * be a slightly generic dialog title, not a dead first-run task.
 *
 * ── FOUR ANSWERS, AND THE CLIENT KEYS ON `reason` ALONE ──────────────────
 *   200 {ok:true, path}                the person chose a folder
 *   200 {ok:false, reason:'cancelled'} they dismissed the dialog — not an error
 *   501 {ok:false, reason:'no-dialog'} this build/platform has no picker at all
 *   500 {ok:false, reason:'failed'}    a picker that should work did not
 * `no-dialog` is the one the UI has to treat as a FACT rather than a failure:
 * a chooser that keeps offering a button which cannot work is worse than one
 * that withholds it and says why (v3.16.1), and the typed field beside it is
 * the answer in that state.
 */
const PICK_PATH_PROMPTS = Object.freeze({
  foundations: 'Choose the folder that holds this project’s foundations:',
  // v4.17.0 (A12): Setup's "Choose…" for a project's folder.
  project: 'Choose this project’s folder:',
  generic: 'Choose a folder:',
});

export async function pickPathHandler(req, res, deps = null) {
  const caps = (deps && deps.caps) || getCapabilities();
  const execAsync = (deps && deps.execAsync) || defaultExec;
  const pickHook = (deps && Object.hasOwn(deps, 'pickFolderHook'))
    ? deps.pickFolderHook
    : getDesktopHook('pickFolder');

  const key = req && req.body && typeof req.body.prompt === 'string' ? req.body.prompt : '';
  // `Object.hasOwn`, not `PICK_PATH_PROMPTS[key]` guarded by truthiness: the
  // own-property test is what stops `__proto__` / `constructor` reaching the
  // lookup at all, which is the rule `normalizeResponseStyle` and
  // `listOfferableModels` already carry in this tree.
  const prompt = Object.hasOwn(PICK_PATH_PROMPTS, key)
    ? PICK_PATH_PROMPTS[key] : PICK_PATH_PROMPTS.generic;

  const noDialog = (detail) => res.status(501).json({
    ok: false, reason: 'no-dialog',
    message: 'This build cannot open a folder picker' + (detail ? ` (${detail})` : '') + '.',
    hint: 'Type or paste the full path to the folder instead.',
  });

  if (caps.folderPickerStyle === 'native-dialog') {
    // NOT a fallback to osascript, for the reason `pickFolderHandler` records
    // at length: under the hardened runtime a missing usage description kills
    // the process rather than returning an error.
    if (typeof pickHook !== 'function') return noDialog('no desktop shell');
    let picked;
    try { picked = await pickHook({ prompt }); }
    catch (err) {
      return res.status(500).json({
        ok: false, reason: 'failed',
        message: (err && err.message) || 'The folder picker failed.',
        hint: 'You can type or paste the full path instead.',
      });
    }
    const p = typeof picked === 'string' ? picked.trim() : '';
    return p ? res.json({ ok: true, path: p }) : res.json({ ok: false, reason: 'cancelled' });
  }

  // v3.87.1: Windows' own folder dialog (see pickFolderHandler). PowerShell
  // that cannot start is the `no-dialog` FACT, so the UI shows the typed field.
  if (((deps && deps.platform) || process.platform) === 'win32') {
    const winPick = (deps && deps.pickFolderWin32) || pickFolderWin32;
    const got = await winPick({ prompt });
    if (got && got.kind === 'picked' && String(got.path || '').trim()) {
      return res.json({ ok: true, path: String(got.path).trim() });
    }
    if (got && got.kind === 'cancelled') return res.json({ ok: false, reason: 'cancelled' });
    if (got && got.kind === 'unavailable') return noDialog(got.message ? got.message.replace(/\.$/, '') : '');
    return res.status(500).json({
      ok: false, reason: 'failed',
      message: (got && got.message) || 'The folder dialog failed.',
      hint: 'You can type the path instead.',
    });
  }

  // v3.89.1: Linux's own folder dialog (see pickFolderHandler).
  if (((deps && deps.platform) || process.platform) === 'linux') {
    const linuxPick = (deps && deps.pickFolderLinux) || pickFolderLinux;
    const got = await linuxPick({ prompt });
    if (got && got.kind === 'picked' && String(got.path || '').trim()) {
      return res.json({ ok: true, path: String(got.path).trim() });
    }
    if (got && got.kind === 'cancelled') return res.json({ ok: false, reason: 'cancelled' });
    if (!got || got.kind === 'unavailable') {
      return res.status(501).json({
        ok: false, reason: 'no-dialog',
        message: LINUX_NO_DIALOG_MESSAGE,
        hint: 'Type or paste the full path to the folder instead.',
      });
    }
    return res.status(500).json({
      ok: false, reason: 'failed',
      message: got.message || 'The folder dialog failed.',
      hint: 'You can type the path instead.',
    });
  }

  try {
    const { stdout } = await execAsync(
      `osascript -e 'POSIX path of (choose folder with prompt ${JSON.stringify(prompt)})'`,
      { timeout: 60000, env: SUBPROCESS_ENV }
    );
    const p = String(stdout || '').trim();
    return p ? res.json({ ok: true, path: p }) : res.json({ ok: false, reason: 'cancelled' });
  } catch (err) {
    const stderr = String(err.stderr || '');
    // A REAL cancel is AppleScript -128, and a killed process is a dialog left
    // open — both `cancelled`, as `pickFolderHandler` classifies them.
    if (stderr.includes('-128') || err.killed === true) return res.json({ ok: false, reason: 'cancelled' });
    // NO `osascript` AT ALL is not a failure of this feature, it is the
    // absence of the feature — and it is the answer that makes the button
    // disappear with a reason instead of failing on every press. A shell
    // reports it as ENOENT or exit 127.
    if (err.code === 'ENOENT' || err.code === 127 || /not found/i.test(stderr)) {
      return noDialog('no folder picker on this system');
    }
    if (err.code === 1 && !stderr.trim()) return res.json({ ok: false, reason: 'cancelled', inferred: true });
    return res.status(500).json({
      ok: false, reason: 'failed',
      message: stderr.trim() || err.message,
      hint: 'If The Curator was recently installed or moved, macOS may be blocking folder access — '
        + 'check System Settings > Privacy & Security > Files and Folders. You can type the path instead.',
    });
  }
}

router.post('/pick-path', (req, res) => pickPathHandler(req, res));

// ── API Keys ────────────────────────────────────────────────────────────────

/** Mask an API key: show only last 4 chars */
function maskKey(key) {
  if (!key || key.length < 8) return key ? '••••' : '';
  return '••••••••' + key.slice(-4);
}

/**
 * Look up the offerable-model catalogue for one provider out of llm.js's
 * `OFFERABLE_MODELS` table, as a hardened OWN-PROPERTY lookup.
 *
 * `provider` here is always one of the two literal strings this route passes
 * in below — never client input — but the lookup is written as if it might
 * not be, on purpose: a bare `table[provider]` would let a future caller that
 * DOES thread user input through this function reach `__proto__` /
 * `constructor` / `toString` and get back an Object.prototype or
 * Function.prototype member instead of the empty-list refusal. `Object.hasOwn`
 * closes that off at the source rather than relying on every future call site
 * remembering to validate its input first.
 *
 * Also tolerant of `table` being `undefined` (the OFFERABLE_MODELS export not
 * existing yet on whatever commit of llm.js is checked out) or malformed
 * (missing provider key, or a non-array value) — always returns an array,
 * never throws.
 *
 * Exported for direct unit testing against a synthetic table, independent of
 * whatever llm.js ships.
 */
export function resolveOfferableModels(table, provider) {
  if (!knownProvider(provider)) return [];
  if (!table || typeof table !== 'object') return [];
  if (!Object.hasOwn(table, provider)) return [];
  const list = table[provider];
  return Array.isArray(list) ? list : [];
}

/**
 * Can this provider actually serve the BUILD LANE — ingest, Health and Compile?
 *
 * ── The P0 this exists to prevent (v3.15.0) ─────────────────────────────────
 * Reproduced before it was fixed: a user with a WORKING Gemini install who
 * merely SAVED an OpenRouter key lost ingest, Health and Compile. Last-saved-
 * wins flipped `activeProvider` to a provider that, AT THAT MOMENT, had no
 * build-lane model — OpenRouter's default and its hand-measured catalogue were
 * both still empty, because this release's rule is that a model may not be
 * offered for a job nobody has measured it doing. So the next
 * `getProviderInfo()` threw. Worse, the GET route swallows that throw in a
 * `catch` that used to be commented "no key configured yet" — but a key IS
 * configured — so nothing on screen said the app was broken.
 *
 * ⚠ DO NOT READ THE ABOVE AS THE CURRENT STATE. This comment previously
 * asserted, in the present tense, that "`DEFAULTS.openrouter` is null and the
 * catalogue is empty BY DESIGN" — and BOTH halves became false within this same
 * release, once three OpenRouter models were measured and admitted. Verified by
 * execution at the time of writing: `getDefaultModel('openrouter')` resolves a
 * real id, and `OFFERABLE_MODELS.openrouter` is non-empty. That is precisely why
 * the paragraph above is now written in the past tense and no live value is
 * restated here: a comment asserting the opposite of its own file is this
 * repo's most reliable early-warning shape, and this one had already turned.
 * The predicate below is the single source of truth — read it, do not read a
 * remembered value out of prose.
 *
 * The rule is the CLASS, not the instance: THE APP MUST NEVER MAKE A PROVIDER
 * ACTIVE THAT CANNOT SERVE THE BUILD LANE. It stays correct once OpenRouter has
 * measured models, and it is already load-bearing for the next provider added
 * the same way — `local` is scaffolded to be exactly that.
 *
 * Fixing this inside getProviderInfo by falling back instead of throwing would
 * be WRONG: the throw is honest, and silently serving a provider other than the
 * one `activeProvider` names is this project's named dead-data shape.
 *
 * ── Why it lives in the ROUTE and not in brain/config.js ────────────────────
 * The answer is llm.js's (which model resolves, and whether it may build), and
 * llm.js imports brain/config.js — so computing it there needs a cycle. That is
 * forbidden by a standing offline invariant whose comment states the
 * architecture outright: "config.js must not import llm.js (cycle), so
 * validation cannot live there." This file already namespace-imports llm.js for
 * exactly this purpose, so the predicate belongs here and is INJECTED into the
 * storage layer via `opts.canActivate`.
 *
 * ── Degradation is asymmetric ON PURPOSE ────────────────────────────────────
 * The only HARD requirement is that a non-empty model id resolves — precisely
 * the mechanism that broke — and that is decided by `getDefaultModel`, a
 * long-standing export. `isBuildLaneModel` is newer, so when it is absent this
 * falls back to "a model resolved, therefore it can build", which is exactly
 * the truth for Gemini and Anthropic before this release. Making a missing
 * export mean "cannot build" would silently kill last-saved-wins for both, a
 * far worse regression than the bug being fixed.
 */
export function providerCanBuild(provider) {
  if (!knownProvider(provider)) return false;
  if (typeof llmModule.getDefaultModel !== 'function') return true; // see degradation note
  let model = null;
  try { model = llmModule.getDefaultModel(provider); } catch { return false; }
  if (typeof model !== 'string' || !model) return false;
  if (typeof llmModule.isBuildLaneModel === 'function') {
    return !!llmModule.isBuildLaneModel(provider, model);
  }
  return true;
}

/**
 * THE ONE accessor for "which models may this provider offer right now".
 *
 * `OFFERABLE_MODELS` is the frozen STATIC table. For OpenRouter it is a PARTIAL
 * VIEW: `setOpenRouterCatalogue()` admits measured entries into a separate
 * dynamic list, and llm.js's `listOfferableModels` is documented as "the
 * accessor every consumer should read (including the route that serialises the
 * picker)". Reading the static table here would compute a catalogue correctly
 * and then never show it — this project's named dead-data shape. Latent only
 * while both sources are empty; live the moment the measured catalogue lands,
 * which is this same release.
 *
 * ── Why BOTH call sites in this file go through here ────────────────────────
 * The build-lane check and the picker serialiser could defensibly differ:
 * reading the static table fails CLOSED for a build pin (a dynamically-admitted
 * model would be refused) but fails by HIDING for the picker. They do NOT
 * differ, and the reason is not squeamishness — it is that an ACCIDENTAL
 * asymmetry and a DELIBERATE one are indistinguishable six months later, which
 * is how this repo's comment-contradicts-code defects start. One accessor, one
 * rule, stated once.
 *
 * In practice the build-lane path never reaches the fallback anyway:
 * `isBuildLaneAllowed` delegates to llm.js's `isBuildLaneModel`, which resolves
 * through `findOfferableModel` -> `listOfferableModels` and is therefore ALREADY
 * dynamic-aware. This helper's job is to make the DEGRADED path agree with the
 * authoritative one instead of quietly diverging from it.
 *
 * Falls back to the static table only when the export is absent — the same
 * namespace-import degradation contract as knownProvider/isBuildLaneAllowed.
 * Always returns an array, never null.
 */
export function offerableFor(provider) {
  if (typeof llmModule.listOfferableModels === 'function') {
    const list = llmModule.listOfferableModels(provider);
    return Array.isArray(list) ? list : [];
  }
  return resolveOfferableModels(llmModule.OFFERABLE_MODELS, provider);
}

/**
 * `offerableFor`, with ONE additive field per entry: `measuredBy`.
 *
 * ── WHY IT IS JOINED HERE AND NOT STAMPED ON THE FROZEN ENTRY ───────────────
 * It has three values — 'curator' (we measured it against the real ingest
 * prompt), 'user' (this installation measured it on its own pages via "Test on
 * my wiki"), and null (nobody has) — and the middle one depends on live
 * per-installation state a frozen catalogue cannot know. Stamping two of the
 * three onto the entry and letting the client join the third back on would put
 * one field name on two different quantities, which is the defect v3.17.1
 * records. So llm.js owns the single producer (`measurementProvenance`) and
 * this is the only place its answer is attached.
 *
 * The entries are still serialised verbatim — this SPREADS rather than mutates,
 * so the frozen objects `listOfferableModels` returns are untouched and every
 * existing field keeps its existing meaning. `suitability`, `dominated`,
 * `caution`, `jsonRaw`, `medianLatencyMs` and `outlinePages*` are all left
 * alone: suites pin them, and this field answers a question none of them does.
 *
 * IT IS NOT A QUALITY SCORE. `null` means UNMEASURED, never BAD — a
 * hand-measured model may be flagged `caution` and a fetched one may be
 * excellent and simply unprobed. Price stays a displayed FACT and is not
 * consulted here at all.
 *
 * Degrades to the plain list when the export is absent, the same
 * namespace-import contract as `knownProvider` / `isBuildLaneAllowed`: a
 * missing field reads as "we do not know", which is the safe direction.
 */
function withMeasurement(provider) {
  const list = offerableFor(provider);
  if (typeof llmModule.measurementProvenance !== 'function') return list;
  return list.map(e => ({ ...e, measuredBy: llmModule.measurementProvenance(provider, e.id) }));
}

/**
 * Is `provider` a provider this app knows how to talk to?
 *
 * Every mutating route below gates on THIS, not on its own inline
 * `p !== 'gemini' && p !== 'anthropic'` pair. Four hand-maintained copies of a
 * membership list is precisely the shape that produced the v3.2.0 CRITICAL, and
 * v3.10.1 found the two-armed version of it silently writing one provider's key
 * into another provider's slot.
 *
 * llm.js owns the answer (it owns DEFAULTS / FALLBACK_CHAINS / OFFERABLE_MODELS),
 * so this delegates to `isKnownProvider` whenever that export is present. The
 * local list is a load-order fallback for the window in which this file is
 * checked out against an llm.js that has not yet grown the export — the same
 * reason the namespace import at the top of this file exists. It is not a
 * second RULE, only a second copy of a three-string set, and it fails in the
 * SAFE direction: an unknown string is refused either way.
 */
const KNOWN_PROVIDERS_FALLBACK = Object.freeze(['gemini', 'anthropic', 'openrouter']);

export function knownProvider(provider) {
  if (typeof llmModule.isKnownProvider === 'function') {
    return !!llmModule.isKnownProvider(provider);
  }
  return KNOWN_PROVIDERS_FALLBACK.includes(provider);
}

/** Refusal body shared by every provider-shaped route below. */
function badProvider(res) {
  return res.status(400).json({
    error: `provider must be one of: ${KNOWN_PROVIDERS_FALLBACK.join(', ')}`,
  });
}

/**
 * May this model be PINNED as the build model — the one that runs ingest,
 * Health and Compile?
 *
 * ── This closes a live hole, it is not new plumbing (v3.15.0) ───────────────
 * `suitability: 'chat-only'` has, until now, been read in exactly three places,
 * all of them badge rendering. NOTHING enforced it. This route gated on
 * `isOfferableModel` plus a saved key, so a user could pin
 * `gemini-3.5-flash-lite` — measured emitting JSON that neither the parser nor
 * the repair pass could fix in 2 of 9 real ingest runs, and badged "not for
 * ingest" on the very screen they clicked — as the model that builds their
 * wiki. The badge said one thing and the button did another.
 *
 * The lane is llm.js's to define (it holds the catalogue and the measurements),
 * so this delegates to `isBuildLaneModel` when that export is present. The
 * fallback reads the SAME `suitability` field off the SAME catalogue entry
 * rather than re-deriving a rule, and fails CLOSED when the entry cannot be
 * found. See knownProvider() above for why a fallback exists at all.
 *
 * CHAT IS UNAFFECTED — a chat-only model stays fully pickable in the chat
 * composer. This gate is about the build lane only.
 */
export function isBuildLaneAllowed(provider, modelId, offerableTable) {
  if (typeof llmModule.isBuildLaneModel === 'function') {
    return !!llmModule.isBuildLaneModel(provider, modelId);
  }
  // offerableFor, not the static table — see its docblock on why this file has
  // exactly one accessor. `offerableTable` is retained as a parameter purely so
  // a unit test can drive this degraded branch against a synthetic catalogue.
  const entry = (offerableTable === undefined ? offerableFor(provider)
                                              : resolveOfferableModels(offerableTable, provider))
    .find(m => m && typeof m === 'object' && m.id === modelId);
  if (!entry) return false;
  return entry.suitability !== 'chat-only';
}

// ─────────────────────────────────────────────────────────────────────────────
// THE PROVIDERS PAGE'S DERIVED FACTS — COMPUTED HERE, NEVER IN THE CLIENT
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Every offer the user can currently reach, as `{provider, entry}` pairs, in
 * ONE cheapest-first order across all connected providers.
 *
 * KEY-GATED THE SAME CONFIG-ONLY WAY AS `offerable` (`keys.*ApiKey`, never
 * `getEffectiveKey`/.env — the v3.0.13 rule), so every count and every
 * "cheapest" claim below describes exactly the list the user is being shown.
 *
 * SORTED WITH llm.js's OWN `compareOfferablePrice`. The obvious alternative —
 * comparing `.input` here — is the null-coercion trap that function was written
 * to close: a free entry prices as `null`, which coerces to 0 in arithmetic and
 * silently "works" until the day a free model is not actually cheapest.
 */
function connectedOffers(keys) {
  const out = [];
  const gate = { gemini: keys.geminiApiKey, anthropic: keys.anthropicApiKey, openrouter: keys.openrouterApiKey };
  for (const provider of KNOWN_PROVIDERS_FALLBACK) {
    if (!gate[provider]) continue;
    for (const entry of offerableFor(provider)) out.push({ provider, entry });
  }
  if (typeof llmModule.compareOfferablePrice === 'function') {
    out.sort((a, b) => llmModule.compareOfferablePrice(a.entry, b.entry));
  }
  return out;
}

/**
 * WHO measured this model against the real ingest prompt: `'curator'`, `'user'`
 * or `null`.
 *
 * ── WHY THIS IS NOT A BOOLEAN, AND WHY THE ROUTE SENDS THE STRING ───────────
 * `measurementProvenance` (llm.js) already computes THREE states in one place,
 * and its own docblock says why they must not be collapsed: 'curator' is "we
 * measured this across many documents", 'user' is "you ran nine last Tuesday",
 * and `null` is "nobody has looked" — three different epistemic claims. This
 * route briefly sent `build.facts.measured` as a BOOLEAN, and the Providers
 * page then had to guess: a `true` could only be rendered as ONE of the two
 * badges, so a model the user had qualified on their own wiki was badged
 * "measured by The Curator". That is the exact collapse the whole
 * measured/qualified split exists to prevent, and the client cannot undo it —
 * the distinguishing fact never left the server.
 *
 * So the wire carries the string, `measurementChip` reads it off the wire, and
 * this file owns no second copy of the rule. Anything that only needs the
 * yes/no — the facet count, the cheapest-measured filter — asks `hasMeasurement`
 * below, which is derived FROM this one so the two cannot disagree.
 */
function measuredBy(provider, modelId) {
  return typeof llmModule.measurementProvenance === 'function'
    ? llmModule.measurementProvenance(provider, modelId)
    : null;
}

/** Has ANYONE measured it? Derived from `measuredBy`, never a second rule. */
function isMeasured(provider, modelId) {
  return measuredBy(provider, modelId) !== null;
}

/**
 * The one-line measured summary of a build model, or null when nothing was
 * measured.
 *
 * COMPOSED SERVER-SIDE, from the FIELDS `defineOfferableModel` promoted out of
 * prose (`outlinePagesMedian`, `medianLatencyMs`) — never by regexing a number
 * back out of `note`, which fails silently the day someone rewords a sentence
 * and fails by producing a NUMBER rather than an error.
 *
 * AN ABSENT FIELD OMITS ITS CLAUSE. It never renders "0 pages" or "0s", which
 * would state a measurement nobody took. Both absent returns null, so a client
 * renders nothing rather than an empty fragment.
 */
function outlineNoteFor(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const parts = [];
  // ── THE MEDIAN IS PREFERRED; THE RANGE IS NOT A FALLBACK, IT IS THE OTHER ──
  //    SHAPE THE MEASUREMENT COMES IN.
  // FOUND BY TEST: a first version read `outlinePagesMedian` only and returned
  // null for `gemini-2.5-flash-lite` — the app's own default — which records
  // 18–20 pages as a LOW/HIGH pair and no median. Silently dropping a
  // measurement the user paid for, on the build model's own summary line, is
  // exactly the "computed honestly and dropped by a consumer" defect this repo
  // keeps recording. `defineOfferableModel` requires both ends of a range or
  // neither, so the pair is safe to render as one.
  if (Number.isInteger(entry.outlinePagesMedian) && entry.outlinePagesMedian > 0) {
    parts.push(`plans about ${entry.outlinePagesMedian} pages per source`);
  } else if (Number.isInteger(entry.outlinePagesLow) && Number.isInteger(entry.outlinePagesHigh)) {
    parts.push(entry.outlinePagesLow === entry.outlinePagesHigh
      ? `plans about ${entry.outlinePagesLow} pages per source`
      : `plans ${entry.outlinePagesLow}–${entry.outlinePagesHigh} pages per source`);
  }
  if (Number.isFinite(entry.medianLatencyMs) && entry.medianLatencyMs > 0) {
    parts.push(`about ${Math.round(entry.medianLatencyMs / 1000)}s per call`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * The cheapest model, among the providers the user has CONNECTED, that has been
 * measured and may build a wiki.
 *
 * ── THIS MUST BE SERVER-SIDE, AND THAT IS NOT A STYLE PREFERENCE ────────────
 * `renderBuildList`'s docblock refuses a client-side cross-provider price
 * comparator in as many words: it would be a second opinion about a MONEY fact,
 * and it would have to decide for itself what `null` means for a free model.
 * The route already owns `resolveModelPrice` and `isFreeModel` through llm.js,
 * so the answer is computed once, here, beside the price it is derived from.
 *
 * ── IT IS DERIVED FROM THE UNFILTERED, PRICE-ORDERED LIST ───────────────────
 * `connectedOffers` is the WHOLE population in cheapest-first order — not a
 * display list, not a facet-filtered list, and never "index 0 of whatever the
 * user is currently sorting by". That distinction is the exact defect the
 * router audit found in the client's `cheapest` badge, which read index 0 of an
 * already-sorted-and-filtered array and therefore badged the DEAREST row as
 * cheapest under "most expensive first". Two filters apply and both are
 * PROPERTIES OF THE MODEL, never of the view: it must be able to build, and
 * somebody must have measured it.
 *
 * `priceIn`/`priceOut` are `null` for a FREE model — free is a price we know
 * exactly, and it has no per-token figure to quote. A client must render that
 * as free, never as "unpriced" and never as $0.00.
 *
 * `same: true` means it IS the model already in force, which is the common and
 * happy case; the sentence then reads "the one you are already using" rather
 * than offering a switch to where the user already is.
 */
/**
 * The decision itself, as a PURE function over a price-ordered population.
 *
 * ── WHY IT IS SPLIT OUT (found by mutation) ────────────────────────────────
 * Driven only through the shipped catalogue, BOTH filters below come back GREEN
 * when deleted — not because they are wrong but because the shipped data cannot
 * currently distinguish them: on every connected install the cheapest row
 * happens to satisfy both. A guard that no reachable input can exercise is a
 * guard nobody can prove. Taking the population as an ARGUMENT lets a suite
 * drive the two cases the real catalogue does not contain (a cheapest row that
 * is measured but chat-only; a cheapest row that could build but was never
 * measured), so each filter is individually necessary against something.
 *
 * The predicates are injected for the same reason: a suite must be able to make
 * one true and the other false on the SAME row.
 */
export function pickCheapestMeasuredBuild(offers, opts = {}) {
  const canBuild = typeof opts.isBuild === 'function' ? opts.isBuild : () => false;
  const measured = typeof opts.isMeasured === 'function' ? opts.isMeasured : () => false;
  // ── THE THIRD FILTER, AND IT IS THE ONLY ONE THAT IS ABOUT *NOW* ──────────
  // `isBuild` and `isMeasured` are properties of the catalogue: they were true
  // yesterday and will be true tomorrow. This one is a property of the
  // PROVIDER'S LIVE LIST, and it is the reason this filter had to exist at all:
  // v3.53.0 shipped a retired-model banner that said `minimax/minimax-m3:free`
  // is no longer offered, DIRECTLY ABOVE a sentence recommending the same id as
  // the cheapest thing the user could be running. Two statements about one
  // model, on one screen, contradicting each other.
  //
  // DEFAULTS TO `() => false` — i.e. to excluding NOTHING — for the same reason
  // the other two default to their permissive-in-the-safe-direction values: a
  // caller that does not pass it gets the pre-existing behaviour exactly, and a
  // degraded `catalogueAbsence` (an older llm.js, a provider nobody has
  // checked) removes no candidate. UNKNOWN MUST NOT REMOVE A CANDIDATE. Only a
  // POSITIVE `missing` verdict does — the same rule the ingest pre-spend gate
  // and the qualification preflight state in as many words, and the rule this
  // repo has broken most often in the other direction.
  const missing = typeof opts.isMissing === 'function' ? opts.isMissing : () => false;
  for (const { provider, entry } of (Array.isArray(offers) ? offers : [])) {
    if (!entry || typeof entry !== 'object') continue;
    // BOTH CONDITIONS, and neither is redundant in principle even where the
    // shipped data cannot tell them apart today. "May build" is a lane verdict;
    // "measured" is an epistemic one, and this project's standing rule is that a
    // model may not be offered for a feature nobody has measured it against.
    // A future lane that admitted an unmeasured model — the `local` provider is
    // scaffolded — would make the second check the only thing standing between
    // an unmeasured model and a sentence recommending it by price.
    if (!canBuild(provider, entry.id)) continue;
    if (!measured(provider, entry.id)) continue;
    // A model the provider has WITHDRAWN cannot be recommended by price. It has
    // no price any more — it has no listing.
    if (missing(provider, entry.id) === true) continue;
    return {
      model: entry.id,
      provider,
      priceIn: typeof entry.input === 'number' ? entry.input : null,
      priceOut: typeof entry.output === 'number' ? entry.output : null,
      // Same reason as `facts.free` on the route: a free row's prices are null,
      // and null alone cannot say WHICH null it is. The docblock above already
      // refuses to let the client "decide for itself what null means for a free
      // model" — this is the field that means it never has to.
      free: entry.free === true,
      same: provider === opts.currentProvider && entry.id === opts.currentModel,
    };
  }
  return null;
}

/**
 * Three-valued availability for one model, for the wire.
 *
 * `true | false | null`, and `null` IS A VALUE, not an omission: it means we
 * have no listing for that provider — nobody has run a check in this process,
 * the last one failed, or the provider was never connected. "We could not
 * check" must never be served as "it is present". That is the same rule
 * `syncOpenRouterCatalogue` states about expiry evaluation and
 * `summariseOpenRouterKeyCheck` states about `valid`, and it is the rule this
 * repo has broken most often (v3.15.0 found a fact collapsed with its absence
 * in eight places in one release).
 *
 * Namespace-guarded like every other `llmModule` read here: a build shipped
 * before `catalogueAbsence` existed resolves it to `undefined` and reports
 * `null`, which is exactly the honest answer.
 */
function liveMissingFor(provider, modelId) {
  if (!provider || !modelId) return null;
  if (typeof llmModule.catalogueAbsence !== 'function') return null;
  const verdict = llmModule.catalogueAbsence(provider, modelId);
  if (verdict === 'missing') return true;
  if (verdict === 'present') return false;
  return null;
}

function cheapestMeasuredBuild(keys, currentProvider, currentModel) {
  return pickCheapestMeasuredBuild(connectedOffers(keys), {
    isBuild: isBuildLaneAllowed,
    isMeasured,
    // ONE PRODUCER for the availability verdict, shared with `build.liveMissing`
    // and `liveMissingByModel` below — so the sentence in block 2 and the banner
    // above it cannot disagree about one model. `=== true` is the whole gate:
    // `liveMissingFor` returns null for "we could not check", and a null must
    // leave the candidate standing.
    isMissing: (provider, modelId) => liveMissingFor(provider, modelId) === true,
    currentProvider,
    currentModel,
  });
}

/**
 * The ingest recommendation, or null. A recommendation is a claim we can show
 * our working for: Haiku 5.5 measured 88% of facts captured (78% on a stricter
 * judge) at $0.020 a source, against Flash Lite 3.5's 39% (24%) at $0.033 and
 * Flash Lite 3.1's 28% (16%) at $0.026 — six real sources, 12 runs each,
 * 2026-11-07. Null without a saved Anthropic key, when the model is not
 * build-lane, or when the provider's live list says it is gone.
 */
function recommendedIngestFor(keys, currentProvider, currentModel) {
  const rec = llmModule.INGEST_RECOMMENDATION;
  if (!rec || !keys || !keys.anthropicApiKey) return null;
  try {
    if (!isBuildLaneAllowed(rec.provider, rec.model)) return null;
    if (liveMissingFor(rec.provider, rec.model) === true) return null;
  } catch { return null; }
  const entry = offerableFor(rec.provider).find(e => e && e.id === rec.model) || null;
  return {
    provider: rec.provider,
    model: rec.model,
    label: entry && entry.label ? entry.label : rec.model,
    why: rec.why,
    same: currentProvider === rec.provider && currentModel === rec.model,
  };
}

/** GET /api/config/api-keys — returns masked keys + active provider info */
router.get('/api-keys', (_req, res) => {
  const keys = getApiKeys();
  let provider = null;
  // TWO DIFFERENT FACTS REACH THE CATCH BELOW, and the comment that used to sit
  // here named only one of them ("no key configured yet"), which is why the
  // build-lane P0 documented at providerCanBuild was invisible on screen:
  //   (a) genuinely no key anywhere — the honest first-run case;
  //   (b) a key IS configured, but `activeProvider` resolves to a provider
  //       with no build-lane model, or to the explicit `null` sentinel
  //       ("we decided: nobody" — recorded by setApiKeys / clearApiKey when
  //       every candidate was refused). getProviderInfo throws for both.
  // Swallowing is still right HERE — this is a status read, and a 500 on the
  // screen the user opens to fix their keys would be worse than a null. What
  // is NOT right is calling it (a). The response already carries the honest
  // signal for both: `activeProvider: null` plus `hasGeminiKey` /
  // `hasAnthropicKey` / `hasOpenrouterKey`, so a caller can tell "no key" from
  // "keys, but nobody can build" without a new field.
  try {
    provider = getProviderInfo();
  } catch { /* see the two cases above — deliberately not distinguished here */ }

  // llm.js's frozen { gemini: [...], anthropic: [...] } catalogue of models the
  // UI may OFFER a user to pick, cheapest-first, each entry carrying pricing +
  // capability + a measured per-feature suitability reason. Read via the
  // namespace import so a not-yet-shipped export resolves to `undefined`
  // (handled by resolveOfferableModels) instead of crashing module load.
  res.json({
    geminiApiKey:     maskKey(keys.geminiApiKey),
    anthropicApiKey:  maskKey(keys.anthropicApiKey),
    openrouterApiKey: maskKey(keys.openrouterApiKey),
    // Config-only (Settings) key presence. The chat model selector keys off
    // THESE so it mirrors exactly what the user has connected in Settings — a
    // key removed via Disconnect (but still in .env) must not appear or be usable
    // in chat. (getEffectiveKey / .env still drives the GLOBAL provider for the
    // documented dev fallback; the per-chat selector is deliberately config-only.)
    //
    // hasGeminiKey / hasAnthropicKey MUST NOT be renamed or removed. The
    // shipping pre-redesign frontend's first-run check used to read exactly
    // these two — that shell (reachable at /old, `src/public/app.js`) was
    // deleted in v3.41.0 and /old now just redirects to / — but the field
    // names stay pinned to what any client, present or future, would
    // reasonably expect: their absence would make a first-run check believe
    // no key is configured and re-fire onboarding for an already-configured
    // user, which was the shape of the historical /old defect this guards
    // against. hasOpenrouterKey is purely ADDITIVE beside them.
    hasGeminiKey:     !!keys.geminiApiKey,
    hasAnthropicKey:  !!keys.anthropicApiKey,
    hasOpenrouterKey: !!keys.openrouterApiKey,
    // ── PER-PROVIDER `connected`, KEYED BY PROVIDER NAME ─────────────────────
    // The SAME three booleans as hasXKey, in a shape a client can iterate over
    // a provider list with instead of hand-writing three field names. Two field
    // names for one fact is normally this repo's named defect — it is accepted
    // here on one condition, asserted by the suite: they are DERIVED FROM ONE
    // EXPRESSION each, in one place, so they cannot disagree. The hasXKey names
    // are pinned by an older contract and cannot be removed (see above); a
    // provider added later would otherwise need a fourth hand-written name.
    connected: {
      gemini:     !!keys.geminiApiKey,
      anthropic:  !!keys.anthropicApiKey,
      openrouter: !!keys.openrouterApiKey,
    },
    activeProvider:  provider?.provider || null,
    activeModel:     provider?.model || null,
    // Current default model id per provider, so the chat model selector's label
    // stays in sync with DEFAULTS automatically when we bump to a newer model.
    //
    // DELIBERATELY a { gemini: '<id>', anthropic: '<id>' } map of STRINGS ONLY —
    // never touch this shape. The shipping pre-redesign frontend (src/public/app.js,
    // `chat-dd-opt-desc` in the model-selector dropdown) used to render it as
    // `escHtml(models[p] || '')`, and `escHtml` starts with `String(str)` — so
    // an object or array here would have rendered the literal text
    // "[object Object]" in production for every user on that shell. That shell
    // (reachable at /old) was deleted in v3.41.0 and /old now just redirects
    // to /, but the shape stays pinned for whatever client reads it next. The
    // new offerable catalogue below is deliberately a SEPARATE, additive field
    // for exactly this reason.
    //
    // v3.15.0: `openrouter` is added as a third STRING-OR-NULL entry. Two facts
    // made that safe for /old while it was still live, and both were checked
    // rather than assumed:
    // (a) /old never enumerated this map — it built its own provider list from
    //     hasGeminiKey/hasAnthropicKey and only ever indexed models[p] for those
    //     two, so a third key was invisible there. /old therefore would not have
    //     offered OpenRouter at all, which was the documented limit at the time.
    // (b) the value it reads is `escHtml(models[p] || '')`, so a null would
    //     render as empty rather than "[object Object]". The invariant this
    //     comment protects is "never an object or array" — null is a legitimate
    //     "this provider has no resolvable default", and is what getDefaultModel
    //     returns for a provider llm.js has not yet grown defaults for.
    models: {
      gemini:     getDefaultModel('gemini'),
      anthropic:  getDefaultModel('anthropic'),
      openrouter: getDefaultModel('openrouter') ?? null,
    },
    // The user's EXPLICIT stored pick per provider, or null where they have not
    // chosen. Additive, and deliberately separate from `models` above: `models`
    // is what the app will actually USE (and now already reflects a stored pick,
    // with no frontend change needed), while this distinguishes "the user chose
    // the default" from "the user chose nothing" — which a picker needs in order
    // to render a selected state honestly. Strings or null only; same shape
    // discipline as `models`.
    //
    // Gated config-only, like `offerable` and hasGeminiKey/hasAnthropicKey: a
    // Disconnected provider reports null here because llm.js will not honour its
    // stored selection either (storedSelection()). The UI must never show a
    // selection the engine has stopped obeying.
    selectedModels: {
      gemini:     keys.geminiApiKey     ? getSelectedModel('gemini')     : null,
      anthropic:  keys.anthropicApiKey  ? getSelectedModel('anthropic')  : null,
      openrouter: keys.openrouterApiKey ? getSelectedModel('openrouter') : null,
    },
    // null if primary model is working; populated when the fallback chain kicked in
    // because the pinned default has been retired by the provider.
    fallback:        getFallbackStatus(),
    // The full pickable-model catalogue per provider (cheapest first), for a
    // future model-picker UI. ADDITIVE — `models` above is untouched.
    //
    // Gated the SAME config-scoped way as hasGeminiKey/hasAnthropicKey (i.e.
    // off `keys.*Key` from getApiKeys(), never getEffectiveKey()/.env): a
    // provider the user has Disconnected in Settings must not appear pickable
    // here either, even if a stale .env key would otherwise let the app call it.
    // offerableFor (NOT the raw OFFERABLE_MODELS table) — for OpenRouter the
    // static table is a partial view and the measured catalogue lives beside it.
    // The `keys.*ApiKey ? … : []` gating is UNCHANGED and load-bearing: a
    // provider with no key SAVED IN SETTINGS serialises an empty array whatever
    // any catalogue holds (the v3.0.13 config-scoped rule).
    // 2026-10-08, ADDITIVE: old id → successor for every RETIRED model (see
    // llm.js RETIRED_MODELS), so the chat view can move a remembered pick
    // forward before it resolves it. Not key-gated: it names no offer, only a
    // mapping between ids the app no longer offers and ones it does.
    retiredModels: retiredModelMap(),
    // Fix round R3 (2026-12-08), ADDITIVE: the PLANNING model per keyed
    // provider — the model Ask's step 1 ("choosing pages") runs on when the
    // answer is on that provider (llm.js planningModelFor): { model, source:
    // 'picked'|'moved'|'default', picked: the stored Pro pick or null } | null.
    // Key-gated like `selectedModels`. The browser prices the Ask button's
    // first step on THIS model and Settings says which model chooses pages.
    planning: {
      gemini:     keys.geminiApiKey     ? planningFacts('gemini')     : null,
      anthropic:  keys.anthropicApiKey  ? planningFacts('anthropic')  : null,
      openrouter: keys.openrouterApiKey ? planningFacts('openrouter') : null,
    },
    // Fix round R3, ADDITIVE: the LIGHT answer tier (llm.js LIGHT_ANSWER_MODELS),
    // so an answer on one of them carries "For more detail, choose a stronger model".
    lightModels: Array.isArray(llmModule.LIGHT_ANSWER_MODELS) ? llmModule.LIGHT_ANSWER_MODELS.slice() : [],
    // Fix round R4 (owner decision 2026-12-08), ADDITIVE: the answer model RECOMMENDED for Ask per keyed
    // provider (llm.js recommendedAskModelFor: offerable only) — a tag and a note, never a default.
    recommendedAsk: {
      gemini:     keys.geminiApiKey     ? llmModule.recommendedAskModelFor('gemini')     : null,
      anthropic:  keys.anthropicApiKey  ? llmModule.recommendedAskModelFor('anthropic')  : null,
      openrouter: keys.openrouterApiKey ? llmModule.recommendedAskModelFor('openrouter') : null,
    },
    offerable: {
      gemini:     keys.geminiApiKey     ? withMeasurement('gemini')     : [],
      anthropic:  keys.anthropicApiKey  ? withMeasurement('anthropic')  : [],
      openrouter: keys.openrouterApiKey ? withMeasurement('openrouter') : [],
    },
    // ── PER-MODEL AVAILABILITY, AND WHY IT IS NOT A FIELD ON THE OFFER ──────
    //
    // `{ <provider>: { <modelId>: true | false | null } }`, three-valued per
    // entry, over exactly the population `offerable` above serialises — so a
    // client can answer "has the provider withdrawn THIS row?" for any row it
    // draws, without a second request and without re-deriving anything.
    //
    // THE OBVIOUS PLACE FOR IT WAS INSIDE THE OFFER ENTRY, AND THAT IS WRONG.
    // `test-offerable-models-route.js` §7 asserts `offerable` is BYTE-IDENTICAL
    // across a `recordLiveModelListing` call — "a listing is a fact ABOUT the
    // offers, never a change TO them" — and that assertion is correct, not an
    // obstacle: an availability verdict genuinely is not a property of the
    // offer. Stamping it on the entry would make the catalogue mutate whenever
    // somebody pressed a read-only Check button, which is the same conflation
    // `POST /models/check`'s own docblock refuses one screen down. So the fact
    // sits BESIDE the offers, keyed by id, and `offerable` stays frozen.
    //
    // NULL IS A VALUE. `liveMissingFor` returns null for "no listing for this
    // provider — nobody checked, the check failed, or it was never connected",
    // and on a provider nobody has checked EVERY entry here is null. A client
    // must render that as unknown and never as a warning: a chip saying a model
    // is withdrawn because we could not reach a list endpoint is worse than no
    // chip at all. Key-gated exactly like `offerable` (the v3.0.13 rule), so a
    // Disconnected provider serialises `{}` rather than a map about models no
    // screen is offering.
    liveMissingByModel: (() => {
      const out = { gemini: {}, anthropic: {}, openrouter: {} };
      const gate = {
        gemini: keys.geminiApiKey, anthropic: keys.anthropicApiKey, openrouter: keys.openrouterApiKey,
      };
      for (const p of KNOWN_PROVIDERS_FALLBACK) {
        if (!gate[p]) continue;
        for (const entry of offerableFor(p)) {
          if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string') continue;
          out[p][entry.id] = liveMissingFor(p, entry.id);
        }
      }
      return out;
    })(),
    // ── THE ONE BUILD MODEL, DERIVED ─────────────────────────────────────────
    // What actually builds the wiki right now: one provider, one model, and
    // where the value came from. NOTHING NEW IS STORED for this — it is read
    // straight off the same resolution ingest, Health and Compile use, so it
    // cannot disagree with them, and there is no second field to migrate or to
    // drift. `POST /api-keys/build-model` is the write side.
    //
    // `source` answers the question the old per-provider picker could not: WHY
    // this model. 'env' means LLM_MODEL is overriding everything (the developer
    // escape hatch, which outranks a Settings click by design); 'selected' means
    // the user picked it; 'default' means nobody picked and this is the pinned
    // cheapest model on the active provider. Reported as a fact rather than
    // inferred client-side, because a client re-deriving the precedence ladder
    // would be a second copy of it.
    //
    // Null when no provider can resolve at all — the same honest state
    // `activeProvider: null` above reports, not an error.
    buildModel: (() => {
      const p = provider?.provider || null;
      if (!p) return null;
      const selected = getSelectedModel(p);
      const envModel = (process.env.LLM_MODEL && p === getActiveProvider())
        ? process.env.LLM_MODEL : null;
      return {
        provider: p,
        model: provider?.model || null,
        source: envModel ? 'env' : (selected ? 'selected' : 'default'),
        // Does the STORED pick actually govern? False when LLM_MODEL is
        // overriding it, or when the pick was refused on read (stale id, model
        // pulled after a bad probe, chat-only pinned as build). A picker that
        // shows a stored choice the engine has stopped obeying is this repo's
        // named dead-data shape, in the direction the user notices least.
        selectedHonoured: !!selected && selected === (provider?.model || null),
        // ONE producer for this fact — the same helper `build.facts.measured`
        // uses, so the two objects describing one model cannot disagree.
        measuredBy: measuredBy(p, provider?.model || null),
        // ── HAS THE PROVIDER REMOVED THIS MODEL? true | false | null ─────────
        // ADDITIVE. `null` means we could not check and must render as unknown,
        // never as "present" — see liveMissingFor. Reported ONLY: a `true` here
        // does not and must not change `provider.model` above, which is the very
        // value ingest, Health and Compile resolve. Silently re-pinning on the
        // strength of a cached list is what v3.45.0's Option B removed, and it
        // would move the user's bill without asking.
        liveMissing: liveMissingFor(p, provider?.model || null),
      };
    })(),
    // ── `build` — THE PROVIDERS PAGE'S BLOCK 2, WHOLE ────────────────────────
    //
    // ADDITIVE BESIDE `buildModel` ABOVE, WHICH IS UNCHANGED. Two objects about
    // one subject is normally this repo's named defect, so the split is stated:
    // `buildModel` is a SHIPPED contract with existing consumers and its own
    // fields (`selectedHonoured`, `measuredBy`); `build` is what the Providers
    // page needs to render one block without a second request or a second
    // derivation. Both read the SAME resolved `provider` — the very object
    // ingest, Health and Compile run through — so neither can disagree with the
    // engine or with the other about WHICH model is in force. When the two
    // consumers converge, one goes; until then the overlap is deliberate.
    //
    // `source` gains a FOURTH value the older field cannot express: 'fallback',
    // when the pinned model was refused by the provider and the chain walked to
    // something else. That is the one case where the model in force is not the
    // model anybody chose, and it ranks FIRST because it overrides all three
    // others as a description of what is actually being billed.
    build: (() => {
      const p = provider?.provider || null;
      if (!p) return null;
      // ── NAME THE MODEL THAT ANSWERS (2026-11-07) ──────────────────────────
      // `provider.model` is the model ASKED for. When the fallback chain walked
      // away from it, every call is answered (and billed) by the rung, and this
      // card named the request: measured on a new Gemini key, it read "Flash
      // Lite 2.5" while Flash Lite 3.1 answered every call. The old test here
      // compared the rung with the REQUEST, so it could never be true.
      const requested = provider?.model || null;
      const model = (requested && typeof llmModule.answeringModel === 'function')
        ? llmModule.answeringModel(p, requested) : requested;
      const onFallback = !!model && model !== requested;
      const selected = getSelectedModel(p);
      const envModel = (process.env.LLM_MODEL && p === getActiveProvider())
        ? process.env.LLM_MODEL : null;
      const entry = offerableFor(p).find(e => e && e.id === model) || null;
      return {
        model,
        provider: p,
        source: onFallback ? 'fallback' : (envModel ? 'env' : (selected ? 'selected' : 'default')),
        // The model that was asked for and did not answer, on the fallback
        // source only; null otherwise.
        requestedModel: onFallback ? requested : null,
        // ── RECOMMENDED FOR INGEST (owner decision, 2026-11-07) ──────────────
        // Offered only when an Anthropic key is SAVED and Haiku 5.5 can build.
        // The figures are the measured ones (docs/user-guide.md model table).
        recommendedIngest: recommendedIngestFor(keys, p, model),
        // The facts a user makes a spending decision from, all read off the
        // catalogue entry — never re-typed, never inferred from a family name.
        // Every one is null when the entry does not carry it: absent means
        // UNMEASURED or UNPUBLISHED, and a zero would state a measurement.
        facts: {
          contextLength: entry && Number.isInteger(entry.contextLength) ? entry.contextLength : null,
          priceIn: entry && typeof entry.input === 'number' ? entry.input : null,
          priceOut: entry && typeof entry.output === 'number' ? entry.output : null,
          // THREE-VALUED ('curator' | 'user' | null), never a boolean — see
          // `measuredBy` above. `buildModel.measuredBy` carries the same value
          // from the same producer, so the two objects cannot disagree.
          measured: measuredBy(p, model),
          // FREE IS A PRICE WE KNOW EXACTLY, and it is why `priceIn`/`priceOut`
          // are null on a free model rather than 0 — there is no per-token
          // figure to quote. Without this flag the client cannot tell that null
          // from the OTHER null it means ("unpublished"), so both render blank
          // and a free model looks like an unpriced one. That is the
          // fact-versus-absence collapse this file's own comments keep naming,
          // and here it is about money.
          free: entry && typeof entry.free === 'boolean' ? entry.free : null,
          thinks: entry && typeof entry.thinks === 'boolean' ? entry.thinks : null,
          outlineNote: outlineNoteFor(entry),
        },
        cheapestMeasured: cheapestMeasuredBuild(keys, p, model),
        // Same fact, same producer, same three values as `buildModel.liveMissing`
        // above — the two objects describe one model and are derived from one
        // expression each, which is the condition on which this file already
        // accepts `connected` beside `hasXKey`.
        liveMissing: liveMissingFor(p, model),
        // WHAT THE VERDICT WAS TAKEN AGAINST. A verdict with no denominator is
        // not reviewable: "we checked" is a different claim from "we checked 443
        // ids that OpenRouter published 20 minutes ago". null when unchecked.
        liveListing: typeof llmModule.getLiveModelListing === 'function'
          ? llmModule.getLiveModelListing(p)
          : null,
      };
    })(),
    // ── FACET COUNTS FOR THE "BROWSE EVERY MODEL" SHELF ──────────────────────
    // Counted over the SAME key-gated population `offerable` serialises, so a
    // count and the list beneath it can never disagree. Each is a property of
    // the models, never of a view: no sort, no filter and no cap is applied
    // first — reporting a CAP as a MEASUREMENT is this repo's own twice-shipped
    // defect (v3.35.0's `distinctScopeCount`, v3.37.0's tray rows).
    //
    // `batchHidden` is deliberately NOT a count of anything in that population —
    // those ids were rejected before admission and are not offers. It comes from
    // the last sync's own funnel and is `null` when unknown (an OpenRouter
    // catalogue persisted by an older build carries no funnel). Null must render
    // as unknown: a 0 would assert that no batch-only id was found, which was
    // false for 64 of them on the 2026-09-02 catalogue.
    catalogueCounts: (() => {
      const offers = connectedOffers(keys);
      const meta = keys.openrouterApiKey && typeof llmModule.getOpenRouterCatalogueMeta === 'function'
        ? llmModule.getOpenRouterCatalogueMeta() : null;
      return {
        total: offers.length,
        canBuild: offers.filter(o => isBuildLaneAllowed(o.provider, o.entry.id)).length,
        measured: offers.filter(o => isMeasured(o.provider, o.entry.id)).length,
        free: offers.filter(o => o.entry.free === true).length,
        batchHidden: meta && Number.isFinite(meta.batchHidden) ? meta.batchHidden : null,
      };
    })(),
    // ── CHAT: WHAT A NEW THREAD STARTS ON, AND HOW MUCH IT CAN REACH ─────────
    // `startsOn` is the resolved provider/model — the same pair that answers if
    // the user sends a message without touching the composer's picker — so this
    // is a READOUT of the engine's own answer, not a second derivation of the
    // precedence ladder. `count` is every model pickable in chat, which is the
    // whole connected population: chat has no build-lane gate, deliberately
    // (nothing is at stake in an answer but the cost of that answer).
    chat: {
      startsOn: provider?.provider
        ? { model: provider.model || null, provider: provider.provider }
        : null,
      count: connectedOffers(keys).length,
    },
    // Provenance for the OpenRouter half of `offerable` above — when the live
    // catalogue was fetched and how many entries it holds. Deliberately NOT a
    // second catalogue surface: the models themselves stay in `offerable`, and
    // this only answers "how fresh is that list", which the sync button needs in
    // order to say anything truthful about its own last run. Key-gated exactly
    // like `offerable`, and ADDITIVE — the pre-redesign shell (deleted in
    // v3.41.0; /old now redirects to /) used to read only `models` and the
    // `hasXKey` booleans and ignore unknown fields (the v3.12.0 precedent that
    // added `offerable` itself), a pattern kept here for whatever other client
    // reads this response.
    openrouterCatalogue: keys.openrouterApiKey && typeof llmModule.getOpenRouterCatalogueMeta === 'function'
      ? llmModule.getOpenRouterCatalogueMeta()
      : null,
    // ── THE USER'S OWN MEASUREMENTS ──────────────────────────────────────────
    // Records produced by "Test on my knowledge", keyed by model id so the picker can
    // join them onto `offerable` without a second request.
    //
    // A SEPARATE FIELD, NOT A MUTATION OF `offerable`. The catalogue entries are
    // frozen and are serialised verbatim; more importantly, a locally-qualified
    // model must keep reporting `suitability: 'chat-only'` on the wire, so the
    // UI can badge "you measured this" differently from "we measured this".
    // Folding the qualification into `suitability` would collapse two different
    // epistemic claims into one badge — the thing this whole design exists to
    // prevent.
    //
    // `qualifies` is computed SERVER-SIDE from the same predicate the build-lane
    // gate uses, rather than left for the client to re-derive from the counts. A
    // client-side re-derivation would be a second copy of a money-relevant rule
    // and could disagree with the server about whether a pin will be accepted —
    // this repo's named dead-data shape, in the direction where the user sees a
    // button that is guaranteed to 400.
    //
    // Key-gated exactly like `offerable`, and ADDITIVE (the pre-redesign shell,
    // deleted in v3.41.0 — /old now redirects to / — used to read `models`
    // plus the hasXKey booleans and ignore unknown fields).
    qualifications: keys.openrouterApiKey && typeof llmModule.listLocalQualifications === 'function'
      ? llmModule.listLocalQualifications().map(r => ({
          ...r,
          // Whether this record CURRENTLY grants the build lane. Recomputed on
          // every read, never stored, because it depends on the live catalogue:
          // a model that has left the eligible list stops qualifying the instant
          // it leaves, while the evidence the user paid for is kept and shown.
          qualifies: typeof llmModule.isLocallyQualified === 'function'
            ? llmModule.isLocallyQualified('openrouter', r.modelId)
            : false,
          stillOffered: typeof llmModule.isOfferableModel === 'function'
            ? llmModule.isOfferableModel('openrouter', r.modelId)
            : false,
        }))
      : [],
    minRunsToQualify: QUALIFY_MIN_RUNS,
  });
});

/** POST /api/config/api-keys — save API keys (partial update).
 *  Saving a non-empty key for a provider also marks it as the active provider
 *  ("last-saved-wins" — see setApiKeys in brain/config.js).
 */
router.post('/api-keys', guardConcurrent('save API keys'), (req, res) => {
  const body = req.body || {};

  // Every field this route may write, so the loop below cannot drift from the
  // set of providers the app supports.
  const KEY_FIELDS = ['geminiApiKey', 'anthropicApiKey', 'openrouterApiKey'];

  const update = {};
  for (const field of KEY_FIELDS) {
    const raw = body[field];
    if (raw === undefined) continue;

    // Pre-v3.15.0 this was a bare `raw.trim()`. A non-string value in the body
    // — `{"geminiApiKey": 123}` from any client that is not our own frontend —
    // threw a TypeError out of the handler and surfaced as an HTTP 500 with a
    // stack, rather than the 400 it is. Same class as every other "validate at
    // the boundary" guard in this file.
    if (typeof raw !== 'string') {
      return res.status(400).json({ error: `${field} must be a string` });
    }

    const value = raw.trim();

    // Refuse a MASKED display value being round-tripped back in. GET /api-keys
    // returns `••••••••abcd` for a saved key; if any UI path ever echoed that
    // straight back into a save, the user's real credential would be silently
    // replaced by eight bullets and a fragment of itself — undetectable until
    // the next LLM call failed, and unrecoverable because the original is gone.
    // sharedbrain-config.js has refused exactly this shape (on `…`) since
    // v3.0.6; this is that guard applied to the class rather than to the one
    // route that happened to be audited. A real Gemini/Anthropic/OpenRouter key
    // is ASCII alphanumeric plus dashes/underscores, so no legitimate key
    // contains U+2022.
    if (value && value.includes('••••')) {
      return res.status(400).json({
        error: `${field} looks like the masked value shown in Settings, not a real key. ` +
               'Paste the full key, or leave the field out to keep the one already saved.',
      });
    }

    update[field] = value;
  }

  try {
    // `skippedActivation` is a (usually empty) array of
    // { provider, reason:'no_build_model' } — a key that WAS saved but did not
    // become active because that provider has no build-lane model yet. The save
    // genuinely succeeded, so this is not an error; it is the honest signal the
    // UI needs to explain why the Active row did not move. Without it the user
    // sees a successful save and an unchanged active provider with no reason
    // given, which reads as the app ignoring their click.
    // providerCanBuild is INJECTED, not computed in brain/config.js — that file
    // may not import llm.js (standing no-cycle invariant), and WITHOUT this
    // argument setApiKeys activates NOTHING by design. Never drop it.
    const { skippedActivation, activationDeferred, activationPolicy } =
      setApiKeys(update, { canActivate: providerCanBuild });
    let provider = null;
    try { provider = getProviderInfo(); } catch {}
    res.json({
      ok: true,
      activeProvider: provider?.provider || null,
      activeModel:    provider?.model || null,
      skippedActivation,
      // ADDITIVE (v3.45.0). A key that saved fine and deliberately did NOT take
      // the build lane, because one is already set — the Option B policy working
      // as intended. Kept OUT of `skippedActivation`, which means "could not be
      // activated" and renders as a warning: a working policy announced as a
      // warning on every second key save teaches users to ignore the array that
      // carries the real failure. `activationPolicy` is reported ALWAYS so a
      // client can tell a deferring build from an older always-switching one
      // without inferring it from behaviour.
      activationDeferred,
      activationPolicy,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** POST /api/config/api-keys/disconnect — clear one provider's stored key.
 *  Body: { provider: 'gemini' | 'anthropic' | 'openrouter' }
 *  If the disconnected key was active, active switches to the next provider
 *  that still has a key AND can serve the build lane, or to null.
 *
 * ── THE THIRD BUILD-LANE MOVER, and the last one to be guarded ──────────────
 * Disconnecting the ACTIVE provider REASSIGNS the build lane (ingest, Wiki
 * Health, Compile) to whichever remaining provider holds a key. That is the
 * same reassignment `setApiKeys` and `/api-keys/active` above already gate on
 * `providerCanBuild`, and this call site was the one that did not: it passed a
 * single argument, so `clearApiKey`'s `opts.canActivate` guard — which exists
 * for exactly this and documents this file as the fix — was INERT on the only
 * path a user can reach.
 *
 * NOT an argument-count mismatch: the parameter is defaulted, nothing threw,
 * nothing was undefined. It was an UN-SUPPLIED GUARD, which is why it left no
 * trace. Absent, `clearApiKey` allows unconditionally and hands the lane to the
 * first keyed provider in PROVIDER_ORDER. Measured before this line changed: a
 * config holding a Gemini key and an OpenRouter key, active gemini,
 * `clearApiKey('gemini')` resolved to openrouter with nothing consulted.
 *
 * Harmless only BY LUCK today, because every provider that can hold a key
 * happens to have a build-lane default. It becomes live the moment one does not
 * — `local` is scaffolded to be precisely that (no API key at all), and an
 * OpenRouter whose default is pulled is the same shape. Then: disconnecting one
 * provider silently hands the build lane to a provider that cannot serve it,
 * the next `getProviderInfo()` throws, and the GET route swallows it — so
 * ingest, Health and Compile all break with nothing on screen saying why.
 *
 * The default in `clearApiKey` is ALLOW (not refuse, unlike `setApiKeys`) and
 * that asymmetry is deliberate and documented there — which is exactly why the
 * guarantee has to be the caller supplying the predicate. Never drop this
 * second argument.
 */
router.post('/api-keys/disconnect', guardConcurrent('disconnect an API key'), (req, res) => {
  const { provider } = req.body || {};
  if (!knownProvider(provider)) return badProvider(res);
  try {
    // `rank` (v3.45.0, Option B) orders the survivors CHEAPEST-MEASURED-FIRST
    // rather than by PROVIDER_ORDER. Disconnecting the active provider is the
    // one moment the build lane moves without the user choosing where to, so the
    // destination should be decided by price rather than by position in a
    // hardcoded array. INJECTED for the same no-cycle reason as
    // `providerCanBuild`: brain/config.js may not import llm.js.
    //
    // FAIL-SAFE BY CONSTRUCTION: clearApiKey verifies the returned array is the
    // same SET before using it, so a rank that throws or drops a candidate falls
    // back to PROVIDER_ORDER and can never hand the lane to nobody.
    const disconnect = clearApiKey(provider, {
      canActivate: providerCanBuild,
      rank: (candidates) => {
        const keys = getApiKeys();
        // The cheapest measured build model per surviving provider, taken from
        // the SAME unfiltered price-ordered list the "cheapest measured" line on
        // the Providers page reads — one producer, so the sentence the user was
        // shown and the provider they end up on cannot disagree.
        const rankOf = new Map(candidates.map(p => [p, Number.POSITIVE_INFINITY]));
        connectedOffers(keys).forEach(({ provider: p, entry }, i) => {
          if (!rankOf.has(p) || rankOf.get(p) !== Number.POSITIVE_INFINITY) return;
          if (!isBuildLaneAllowed(p, entry.id) || !isMeasured(p, entry.id)) return;
          rankOf.set(p, i);
        });
        // A stable sort over the ORIGINAL order, so providers with no measured
        // build model keep their PROVIDER_ORDER positions at the back rather
        // than being reshuffled arbitrarily among themselves.
        return [...candidates].sort((a, b) => rankOf.get(a) - rankOf.get(b));
      },
    });
    let info = null;
    // This catch became REACHABLE-WITH-KEYS-CONFIGURED the moment the guard
    // above was supplied: when every remaining candidate is refused,
    // `activeProvider` is the explicit `null` decision and getProviderInfo
    // throws. Swallowing is correct (the disconnect itself succeeded, and a 500
    // would misreport that), and `activeProvider: null` below is the honest
    // report of the outcome. Do not re-label this as "no key configured" — that
    // mislabelling on the GET route is what hid this whole P0.
    try { info = getProviderInfo(); } catch {}
    res.json({
      ok: true,
      activeProvider: info?.provider || null,
      activeModel:    info?.model || null,
      // ── ADDITIVE (v3.45.0): SAY THAT THE BUILD LANE MOVED, AND WHERE TO ────
      // Disconnecting one provider can silently change which provider every
      // subsequent ingest, Health scan and Compile is billed to. It always could;
      // what was missing was any way for the screen to say so. `reason` names the
      // rule that decided it — 'cheapest_measured' when price ordering actually
      // ran and governed, 'first_connected' when it did not (a single candidate
      // needs no ordering), 'all_refused'/'none_left' when nobody inherited.
      // Reported straight from clearApiKey's own report, which re-reads the
      // config rather than echoing what it believes it wrote.
      buildLaneMoved: !!disconnect && disconnect.wasActive,
      previousActive: disconnect ? disconnect.previousActive : null,
      reason: disconnect ? disconnect.reason : null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── The GitHub READ-ONLY token (v3.65.2) ───────────────────────────────────
//
// Four routes, and the shapes are a JOIN: views/memory.js reads the GET to
// say whether a token is saved before it offers "Mirror from GitHub", and
// Settings › Knowledge folder writes it. The contract (v3.65.2 §3) fixes them.
//
// THE ONE PLACE A TOKEN VALUE ARRIVES OVER HTTP is the PUT body below, and it
// never leaves the server again: every response here carries presence, the
// last four characters and the kind, and every error names the token's SOURCE
// (`.curator-config.json`), never its value. None of these routes logs its
// body. Mutating methods are covered by server.js's cross-origin guard (it
// matches POST/PUT/DELETE/PATCH) and by the Host-header guard on every method.
//
// PUT and DELETE carry guardConcurrent, like every other credential write in
// this file (scripts/test-route-write-guards.js audits the set). The token is
// read by nothing an ingest, a Health scan or a Compile does — a Documents
// mirror reads it once at the START of its own refresh — so the guard costs a
// user one "wait for it to finish" during a long write and buys the file's one
// rule: a config write never lands mid-write. The TEST route is a read and is
// exempt, on the same reasoning as POST /api-keys/validate: refusing a
// read-only check mid-ingest would deny it exactly when someone is waiting.

/** A thrown message is sanitised twice before it leaves: once for every known
 *  GitHub credential shape, then for the literal value itself — a proxy or a
 *  test double echoing the header back must still not reach the body. */
function tokenFreeMessage(msg, token) {
  let out = sanitizeDetail(String(msg ?? ''));
  if (typeof token === 'string' && token.length >= 8) out = out.split(token).join('[redacted-token]');
  return out.slice(0, 600);
}

/** GitHubReadError codes → the short, stable words this route answers with. */
const GH_TEST_CODES = Object.freeze({
  [READ_ERROR_CODES.UNAUTHORISED]: 'unauthorised',
  [READ_ERROR_CODES.NOT_FOUND]: 'not_found',
  [READ_ERROR_CODES.RATE_LIMIT]: 'rate_limit',
  [READ_ERROR_CODES.NETWORK]: 'network',
  [READ_ERROR_CODES.MALFORMED]: 'malformed',
  [READ_ERROR_CODES.HTTP]: 'http',
});

/** GET /api/config/github-read-token → {ok, present, last4, kind}
 *  `kind` is ADDITIVE to the contract's three fields: the Settings status line
 *  reads "… · fine-grained" after a reload, and the prefix it is derived from
 *  is not secret. */
router.get('/github-read-token', (_req, res) => {
  try {
    const st = getGithubReadTokenStatus();
    res.json({ ok: true, present: st.present, last4: st.last4, kind: st.kind });
  } catch {
    res.status(500).json({ ok: false, code: 'unreadable', message: 'The token status could not be read.' });
  }
});

/** PUT /api/config/github-read-token  body {token}
 *  → {ok, present:true, last4, kind:'fine-grained'|'classic'}; 400 invalid_token. */
router.put('/github-read-token', guardConcurrent('save the GitHub token'), (req, res) => {
  const token = req.body ? req.body.token : undefined;
  // Refused BEFORE the setter, with a fixed sentence: a non-string body field
  // must not reach String() and then a message.
  if (typeof token !== 'string') {
    return res.status(400).json({ ok: false, code: 'invalid_token',
      message: 'Send the token as a string in the "token" field.' });
  }
  try {
    const st = setGithubReadToken(token);
    res.json({ ok: true, present: st.present, last4: st.last4, kind: st.kind });
  } catch (err) {
    if (err && err.code === 'invalid_token') {
      return res.status(400).json({ ok: false, code: 'invalid_token', message: err.message });
    }
    if (err && err.code === 'config_unreadable') {
      return res.status(409).json({ ok: false, code: 'config_unreadable', message: err.message });
    }
    // An unexpected failure (a disk error) — its message is a path at worst,
    // but it is still scrubbed of the value rather than trusted.
    res.status(500).json({ ok: false, code: 'write_failed',
      message: tokenFreeMessage(scrubPaths(err?.message || 'The token could not be saved.'), token) });
  }
});

/** DELETE /api/config/github-read-token → {ok, present:false}
 *  Removes the one key; every other key in the file is carried through. */
router.delete('/github-read-token', guardConcurrent('remove the GitHub token'), (_req, res) => {
  try {
    const st = clearGithubReadToken();
    res.json({ ok: true, present: st.present });
  } catch (err) {
    if (err && err.code === 'config_unreadable') {
      return res.status(409).json({ ok: false, code: 'config_unreadable', message: err.message });
    }
    res.status(500).json({ ok: false, code: 'write_failed',
      message: scrubPaths(err?.message || 'The token could not be removed.') });
  }
});

/** POST /api/config/github-read-token/test  body {remote, ref?}
 *  → {ok:true, repo, ref, sha, requests} | {ok:false, code, message}
 *
 *  Reads with the STORED token only — a `token` field in this body is not
 *  read. Resolves the ref through the read client's own `getRef`: ONE GET
 *  when a ref is named; with none, the repository's default branch is
 *  resolved first (a second GET), because assuming `main` would report a
 *  green test against a branch the mirror will not read. `requests` states
 *  how many were made.
 *
 *  HTTP status: 400 for a refusal of the REQUEST (a malformed repository or
 *  ref, or no token saved), 200 with `ok:false` when the test RAN and GitHub
 *  said no — that is an answer, not a failed request. */
router.post('/github-read-token/test', async (req, res) => {
  const body = req.body || {};
  const parsed = parseGitHubRemote(typeof body.remote === 'string' ? body.remote : '');
  if (!parsed) {
    return res.status(400).json({ ok: false, code: 'invalid_remote',
      message: 'Name the repository as owner/repo (or paste its https:// or git@ address).' });
  }
  let ref = null;
  if (body.ref !== undefined && body.ref !== null && body.ref !== '') {
    if (typeof body.ref !== 'string' || !isValidRef(body.ref.trim())) {
      return res.status(400).json({ ok: false, code: 'invalid_ref',
        message: 'That branch or tag name is not one this app will put in a URL.' });
    }
    ref = body.ref.trim();
  }
  const tk = readGitHubReadToken('config');
  if (!tk.ok) {
    return res.status(400).json({ ok: false, code: 'no_token',
      message: 'No read-only token is saved in Settings › Knowledge folder (.curator-config.json), so there is nothing to test with.' });
  }
  const repo = `${parsed.owner}/${parsed.repo}`;
  let client = null;
  try {
    client = createGitHubReadClient({ token: tk.token, tokenSource: 'config' });
    const got = await client.getRef(parsed.owner, parsed.repo, ref);
    res.json({ ok: true, repo, ref: got.ref, sha: got.sha, requests: client.stats().requests });
  } catch (err) {
    const code = (err && GH_TEST_CODES[err.code]) || 'failed';
    res.json({ ok: false, code, repo,
      message: tokenFreeMessage(err?.message || 'The test did not complete.', tk.token),
      requests: client ? client.stats().requests : 0 });
  }
});

/** POST /api/config/api-keys/active — switch the active provider WITHOUT
 *  re-saving its key. Body: { provider: 'gemini' | 'anthropic' }
 *  Refuses (400) if the requested provider has no stored key.
 */
router.post('/api-keys/active', guardConcurrent('switch the AI provider'), (req, res) => {
  const { provider } = req.body || {};
  if (!knownProvider(provider)) return badProvider(res);
  try {
    // Was a two-armed `provider === 'gemini' ? … : …` reading the config and
    // env fields inline. That is the v3.10.1 shape — a binary ternary has no
    // third arm, so any provider that is not gemini fell through to the
    // ANTHROPIC branch and would have been judged on Anthropic's credential.
    // getEffectiveKey IS "config or env" for one provider, so calling it here
    // removes the copy rather than adding a third arm to it.
    const hasKey = !!getEffectiveKey(provider);
    if (!hasKey) {
      return res.status(400).json({ error: `No ${provider} key is configured — add one before switching to it.` });
    }
    // Refuse LOUDLY rather than succeeding into a broken app. Activating a
    // provider with no build-lane model leaves ingest, Health and Compile
    // throwing on the next call, with nothing on screen saying so (the P0
    // documented at providerCanBuild above). setActiveProvider
    // refuses this too — that is the storage-layer backstop for any other
    // caller — but a silent no-op here would look like the toggle is broken,
    // so the user gets a reason they can act on.
    if (!providerCanBuild(provider)) {
      return res.status(400).json({
        error: `${provider} has no model available for building your knowledge yet, so it cannot be made active — ` +
               'adding sources, Health and Save to wiki would stop working. Your current provider is unchanged.',
        reason: 'no_build_model',
      });
    }
    // Passed for defence in depth. Unlike setApiKeys, setActiveProvider treats
    // an ABSENT predicate as "allow", so the 400 above is the real guarantee on
    // this path — see that function's docblock.
    setActiveProvider(provider, { canActivate: providerCanBuild });
    let info = null;
    try { info = getProviderInfo(); } catch {}
    res.json({
      ok: true,
      activeProvider: info?.provider || null,
      activeModel:    info?.model || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** POST /api/config/api-keys/model — persist the user's model choice for one
 *  provider, WITHOUT changing which provider is active.
 *  Body: { provider: 'gemini' | 'anthropic', model: '<id>' | '' | null }
 *  An empty/null model CLEARS the selection (back to the provider default).
 *  Refuses (400) if the provider has no key SAVED IN SETTINGS, or if the model
 *  is not in OFFERABLE_MODELS for that provider.
 *
 * ── guardConcurrent is load-bearing here, not copied for symmetry ────────────
 * This is the v3.6.0 "config mutation mid-write" class, and the sharpest
 * instance of it yet. resolveProviderDefault consults the stored selection
 * FRESH ON EVERY CALL (it must — a Settings change has to take effect without a
 * restart), and a multi-phase ingest makes 20+ LLM calls over several minutes.
 * Unguarded, a click here mid-ingest would plan the outline on one model and
 * write Phase-2 batches 3..11 on another — v3.6.0's "silently finish it on a
 * different model", verbatim. It would also invalidate Anthropic's prompt cache
 * mid-run (a different model is a different cache namespace, so every cached
 * prefix READ becomes a WRITE at 1.25x — the v3.0.16 saving inverted into a
 * surcharge) and make the queue's per-item spend arithmetic wrong, since price
 * is looked up per model. Its sibling /api-keys/active is guarded for the
 * provider-shaped version of exactly this; leaving the model-shaped one open
 * would be this repo's named "guard applied to a ROUTE rather than a CLASS"
 * pattern for the fifth time.
 *
 * The gate is CONFIG-ONLY (getApiKeys(), never getEffectiveKey/.env), matching
 * `offerable` on GET /api-keys above and storedSelection() in llm.js: a user can
 * only store a choice for a provider they have actually connected in Settings,
 * and llm.js only honours it while that key remains connected. Both ends of the
 * contract agree, so a Disconnect cannot leave a live orphaned selection.
 *
 * Validation is a READ of the single allow-list predicate (isOfferableModel),
 * not a second copy of it — and it is deliberately not the only gate: llm.js
 * re-checks on read, because a stored id can stop being offerable AFTER it was
 * validly written (we pull a model after a bad live probe). Write-time
 * validation exists to give the user a 400 they can act on; read-time
 * validation is what keeps them safe later.
 */
router.post('/api-keys/model', guardConcurrent('change the AI model'), (req, res) => {
  const { provider, model } = req.body || {};
  if (!knownProvider(provider)) return badProvider(res);
  // Absent / empty / null clears the selection. Anything else must be a string.
  const clearing = model === undefined || model === null || model === '';
  if (!clearing && typeof model !== 'string') {
    return res.status(400).json({ error: 'model must be a string' });
  }
  try {
    const keys = getApiKeys();
    // CONFIG-scoped, deliberately (getApiKeys, never getEffectiveKey/.env) —
    // see the docblock above. Looked up by field name from a frozen table
    // rather than a ternary, for the v3.10.1 reason: a binary ternary silently
    // judges every non-gemini provider on Anthropic's credential.
    const KEY_FIELD_BY_PROVIDER = {
      gemini: 'geminiApiKey', anthropic: 'anthropicApiKey', openrouter: 'openrouterApiKey',
    };
    const savedKey = Object.hasOwn(KEY_FIELD_BY_PROVIDER, provider)
      ? keys[KEY_FIELD_BY_PROVIDER[provider]]
      : '';
    if (!savedKey) {
      return res.status(400).json({
        error: `No ${provider} key is saved in Settings — connect one before choosing a model for it.`,
      });
    }
    if (!clearing && !llmModule.isOfferableModel(provider, model)) {
      // Never echo the caller's string back: this repo has a recorded
      // log-forgery / injected-instruction finding from echoing an
      // attacker-controlled value into a user-facing refusal (v3.0.1-beta.20).
      return res.status(400).json({
        error: `That model is not available for ${provider}. Pick one from the list in Settings.`,
      });
    }
    // THE BUILD LANE (v3.15.0). This route pins the model that runs ingest,
    // Health and Compile — not chat. A model measured as unsuitable for that
    // job must not be pinnable for it, however loudly the badge says so: a
    // badge is a label, and until now nothing enforced the label.
    //
    // Naming the model here is deliberate and is NOT the log-forgery shape the
    // sibling refusal above avoids: this branch is reached only AFTER
    // isOfferableModel has confirmed the string is one of OUR catalogue ids, so
    // it is our own literal being echoed, not the caller's. The user needs to
    // know WHICH pick was refused and that it is still usable in chat —
    // otherwise the refusal reads as the picker being broken.
    if (!clearing && !isBuildLaneAllowed(provider, model)) {
      // The message now names the WAY OUT as well as the rule, because for an
      // OpenRouter model there is one: measure it on your own wiki. Without that
      // sentence the refusal reads as a dead end on the exact screen the user
      // opened in order to change their model.
      const canBeMeasured = provider === 'openrouter'
        && typeof llmModule.getLocalQualification === 'function'
        && !llmModule.getLocalQualification(model);
      return res.status(400).json({
        error: `"${model}" has not been measured for building a wiki, so it cannot be the model that ` +
               'runs adding sources, Health and Save to wiki. You can still choose it for a conversation in Ask.' +
               (canBeMeasured
                 ? ` To use it here, run "Test on my knowledge" on its row first — that measures it against ` +
                   `your own pages ${QUALIFY_MIN_RUNS} times and reports what it actually did.`
                 : ' Pick a general-purpose model here instead.'),
      });
    }
    const stored = setSelectedModel(provider, clearing ? '' : model);
    let info = null;
    try { info = getProviderInfo(); } catch {}
    res.json({
      ok: true,
      provider,
      selectedModel: stored,
      // What the app will ACTUALLY use for this provider now — so the UI renders
      // the resolved truth rather than assuming the write took effect verbatim.
      effectiveModel: getDefaultModel(provider),
      activeProvider: info?.provider || null,
      activeModel:    info?.model || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/config/api-keys/build-model — choose THE model that builds the wiki.
 * Body: { provider: 'gemini'|'anthropic'|'openrouter', model: '<id>' }
 *
 * ── WHY THIS EXISTS: A PIN THAT COULD BE INERT ──────────────────────────────
 * `/api-keys/model` above stores a pin PER PROVIDER and deliberately does not
 * touch `activeProvider`. Only the ACTIVE provider's pin governs ingest, Health
 * and Compile, so a user with two connected providers could pick a model, see
 * it marked as chosen, and have it govern nothing — documented in
 * `docs/user-guide.md` as the likeliest user-facing surprise in the whole
 * router. There is exactly ONE build model, and choosing it is one act.
 *
 * So this route names PROVIDER AND MODEL TOGETHER and applies both. It cannot
 * produce an inert selection, because after it returns the pinned model always
 * belongs to the active provider.
 *
 * ── IT ADDS NO NEW STORAGE, AND THAT IS THE SAFETY ARGUMENT ─────────────────
 * The obvious implementation is a new `buildModel: {provider, model}` config
 * key. It was rejected: `activeProvider` + `selectedModels[activeProvider]`
 * ALREADY expresses exactly this, so a second field would be a second source of
 * truth for one fact — the two-hand-maintained-copies shape that produced this
 * repo's v3.2.0 CRITICAL — and it would need a migration, a precedence rule
 * against the old field, and a resolver branch. Instead this route performs the
 * two EXISTING writes atomically from the user's point of view.
 *
 * The consequence is the acceptance criterion for the whole change:
 * `resolveProviderDefault`, `defaultModelFor`, `applyModelOverride`,
 * `storedSelection` and `getDefaultModel` are BYTE-UNCHANGED, so every existing
 * config shape — a per-provider pin, no pin, `LLM_MODEL` set, a stored id whose
 * provider was later disconnected, a stored id no longer offerable, a corrupt
 * hand-edited file — resolves exactly as it did before this route existed.
 * Nothing moves until the user makes a new choice HERE. `test-build-model.js`
 * proves that against the pre-change resolver rather than arguing it.
 *
 * ── WRITE ORDER IS LOAD-BEARING: MODEL FIRST, THEN PROVIDER ─────────────────
 * The two writes are separate `writeRaw` calls, so a crash can land between
 * them. Model-then-provider means the interrupted state is "pin stored, provider
 * not switched" — which is EXACTLY today's behaviour, an inert pin: no worse
 * than the baseline, and repaired by clicking again. The reverse order would
 * leave the provider switched with no pin, silently moving the user onto a
 * different provider's DEFAULT model — a spend change they never asked for.
 *
 * ── IT CANNOT HAND THE BUILD LANE TO A PROVIDER THAT CANNOT BUILD ───────────
 * v3.15.1 records that P0: `clearApiKey` handed the lane onward without the
 * `canActivate` predicate. Here it is closed BY CONSTRUCTION, not by a
 * predicate: the provider is only switched to after this route has already
 * established that it has a key SAVED IN SETTINGS and that `model` is
 * build-lane-eligible for it — so the very model being pinned is the proof that
 * the provider can build. `providerCanBuild` is still passed to
 * `setActiveProvider` for defence in depth, and is re-evaluated AFTER the pin
 * lands so it reads the post-write state rather than the pre-write one.
 *
 * ── guardConcurrent, config-scoped keys, and the 409 ────────────────────────
 * Both inherited unchanged from the two routes this replaces the pair of. The
 * guard is the sharper of the two reasons stated on `/api-keys/model`: this
 * route can change the provider AND the model mid-ingest, so unguarded it could
 * plan an outline on one provider and write Phase-2 batches on another.
 */
/** The planning model of one provider, for the GET payload (fix round R3). */
function planningFacts(provider) {
  try {
    const r = typeof llmModule.planningModelFor === 'function' ? llmModule.planningModelFor(provider) : null;
    return r ? { model: r.model, source: r.source, picked: getPlanningModelPick(provider) } : null;
  } catch { return null; }
}

/**
 * POST /api/config/api-keys/planning-model { provider, model } — Pro's pick of
 * the model that chooses Ask's pages on that provider (fix round R3). Absent /
 * empty / null clears it (back to the provider's planning default). Same gates
 * as the chat lane: a key saved in Settings, an offerable id (any lane: planning
 * builds nothing). Never echoes the caller's string.
 */
router.post('/api-keys/planning-model', guardConcurrent('change the planning model'), (req, res) => {
  const { provider, model } = req.body || {};
  if (!knownProvider(provider)) return badProvider(res);
  const clearing = model === undefined || model === null || model === '';
  if (!clearing && typeof model !== 'string') return res.status(400).json({ error: 'model must be a string' });
  try {
    const keys = getApiKeys();
    const field = { gemini: 'geminiApiKey', anthropic: 'anthropicApiKey', openrouter: 'openrouterApiKey' }[provider];
    if (!keys[field]) return res.status(400).json({ error: `No ${provider} key is saved in Settings — connect one before choosing a model for it.` });
    if (!clearing && !llmModule.isOfferableModel(provider, model)) {
      return res.status(400).json({ error: `That model is not available for ${provider}. Pick one from the list in Settings.` });
    }
    setPlanningModelPick(provider, clearing ? null : model);
    return res.json({ ok: true, provider, planning: planningFacts(provider) });
  } catch (err) {
    return res.status(err && err.code === 'config_unreadable' ? 409 : 500).json({ error: err && err.message ? String(err.message).slice(0, 300) : 'Could not save the planning model.' });
  }
});

router.post('/api-keys/build-model', guardConcurrent('change the AI model'), (req, res) => {
  const { provider, model } = req.body || {};
  if (!knownProvider(provider)) return badProvider(res);
  // Deliberately NO clearing arm, unlike /api-keys/model. "Clear the one build
  // model" has no meaning: something must build the wiki. A user who wants the
  // app default back clears the per-provider pin through the older route, which
  // is still the surface for that.
  if (typeof model !== 'string' || !model) {
    return res.status(400).json({ error: 'model must be a non-empty string' });
  }
  try {
    const keys = getApiKeys();
    // CONFIG-scoped (getApiKeys, never getEffectiveKey/.env) — the v3.0.13 rule,
    // and the same frozen field table `/api-keys/model` uses rather than a
    // ternary, for the v3.10.1 reason.
    const KEY_FIELD_BY_PROVIDER = {
      gemini: 'geminiApiKey', anthropic: 'anthropicApiKey', openrouter: 'openrouterApiKey',
    };
    const savedKey = Object.hasOwn(KEY_FIELD_BY_PROVIDER, provider)
      ? keys[KEY_FIELD_BY_PROVIDER[provider]]
      : '';
    if (!savedKey) {
      return res.status(400).json({
        error: `No ${provider} key is saved in Settings — connect one before choosing a model for it.`,
      });
    }
    // Never echo the caller's string here: unvalidated at this point, and this
    // repo has a recorded log-forgery finding from echoing an attacker-supplied
    // value into a user-facing refusal (v3.0.1-beta.20).
    if (!llmModule.isOfferableModel(provider, model)) {
      return res.status(400).json({
        error: `That model is not available for ${provider}. Pick one from the list in Settings.`,
      });
    }
    // Past this line `model` is one of OUR catalogue ids, so naming it is safe.
    if (!isBuildLaneAllowed(provider, model)) {
      const canBeMeasured = provider === 'openrouter'
        && typeof llmModule.getLocalQualification === 'function'
        && !llmModule.getLocalQualification(model);
      return res.status(400).json({
        error: `"${model}" has not been measured for building a wiki, so it cannot be the model that ` +
               'runs adding sources, Health and Save to wiki. You can still choose it for a conversation in Ask.' +
               (canBeMeasured
                 ? ' To use it here, run "Test on my knowledge" on its row first — that measures it against ' +
                   `your own pages ${QUALIFY_MIN_RUNS} times and reports what it actually did.`
                 : ' Pick a general-purpose model here instead.'),
        reason: 'not_build_lane',
      });
    }

    const providerBefore = getActiveProvider();
    const stored = setSelectedModel(provider, model);      // write 1 — see order note
    const activeAfter = provider === providerBefore
      ? providerBefore
      : setActiveProvider(provider, { canActivate: providerCanBuild });  // write 2

    // REPORT THE OUTCOME, NOT THE REQUEST. `setActiveProvider` returns the
    // resulting provider and is a no-op when it refuses, so a switch that did
    // not take is visible here rather than being asserted by us — the v3.13.2
    // "report the outcome" rule. A refusal is not an error: the pin landed and
    // is simply still inert, which is strictly the pre-change behaviour.
    let info = null;
    try { info = getProviderInfo(); } catch {}
    // What this provider will ACTUALLY use now — resolved, not assumed.
    const effectiveModel = getDefaultModel(provider);

    // ── `inert` MEANS "THE PIN IS NOT IN FORCE", AND IT HAD ONE BLIND SPOT ───
    // It used to test the provider switch ALONE, so it answered only half the
    // question. `getDefaultModel` resolves LLM_MODEL ahead of the stored pin
    // (documented precedence: per-call > LLM_MODEL > stored > DEFAULTS) and
    // `defaultModelFor` returns that env value with no validation, so with
    // LLM_MODEL set this route replied 200 / `inert: false` — asserting the
    // user's choice was in force — while `effectiveModel` in the same body was
    // a DIFFERENT model, potentially a Gemini id sitting under `anthropic`.
    // A spend surface affirming a pin it is not honouring is this repo's named
    // dead-data shape.
    //
    // THE PRECEDENCE IS DELIBERATELY UNCHANGED. LLM_MODEL is a documented dev
    // override and legitimately wins; validating or ignoring it here would make
    // this route disagree with llm.js about which model runs. The fix is to
    // REPORT the outcome, which is what the surrounding code already does for
    // the provider switch: derive from the resolved values rather than
    // restating the request.
    //
    // AND THE APP ALREADY KNEW THIS. `GET /api-keys` computes
    // `buildModel.selectedHonoured` — "does the STORED pick actually govern?
    // False when LLM_MODEL is overriding it" — with a docblock naming the same
    // dead-data hazard. `pinHonoured` below is that identical question asked of
    // the same two values, so the READ surface and the WRITE surface can no
    // longer disagree about one fact. They did: GET said not honoured while
    // POST replied `inert: false` about the very write that produced it.
    //
    // The two arms are asked in the order the user experiences them — a pin
    // under a provider that never activated is inert whatever the model layer
    // then resolves.
    const providerActive = (info?.provider || null) === provider;
    const pinHonoured = effectiveModel === stored;
    const inertReason = !providerActive ? 'provider-not-active'
      : !pinHonoured ? 'model-overridden'
      : null;

    res.json({
      ok: true,
      provider,
      selectedModel: stored,
      effectiveModel,
      activeProvider: info?.provider || null,
      activeModel:    info?.model || null,
      providerSwitched: activeAfter !== providerBefore,
      // ── AVAILABILITY IS A WARNING HERE, NEVER A REFUSAL ──────────────────
      // `true` means the last recorded provider listing did not contain this id.
      // The pin is still SAVED and this is still a 200, deliberately, and the
      // direction is the same one `applyModelOverride` already takes: a stored
      // selection can outlive the list we hold for it, and our list can be
      // stale, wrong or from another machine's sync. Refusing on a cached list
      // would mean a user who knows their model works cannot select it, and it
      // would mean one failed background check locking them out of their own
      // picker. `null` means we never checked and must render as unknown.
      // The surface that actually PREVENTS spend is the pre-spend gate on
      // ingest, which runs against the same predicate at the moment it matters.
      liveMissing: liveMissingFor(provider, stored),
      // The honest failure modes of this route, named rather than implied away:
      //  provider-not-active — the pin landed but the provider did not move.
      //    Only reachable if `setActiveProvider` refused after our own checks
      //    passed (a key that vanished between the two writes).
      //  model-overridden    — the provider IS active and something ahead of the
      //    stored pin in the precedence chain won. LLM_MODEL is the only cause
      //    that exists today; the test is on the RESOLVED value rather than on
      //    `process.env`, so a future rung is covered without being predicted.
      inert: !providerActive || !pinHonoured,
      // STATED LIMIT: no shipping surface reads `inertReason` yet — the /next
      // Settings view branches on `inert` alone and, for the new arm, shows a
      // remediation hint about the provider key that is imprecise for an env
      // override. That is strictly better than the previous behaviour, which
      // said nothing at all and left the user believing the pin took effect.
      inertReason,
    });
  } catch (err) {
    // Raw `fs` and config errors embed absolute paths — on a real install the
    // user's home directory and their cloud-storage layout — and this body is
    // rendered in Settings and pasted into bug reports. `scrubPaths` is the
    // v3.3.0 scrubber, imported from its single home rather than re-derived;
    // it keeps the basename, which is the half that helps.
    res.status(500).json({ error: scrubPaths(String((err && err.message) || 'Unexpected error')) });
  }
});

// ── OpenRouter catalogue sync ───────────────────────────────────────────────

/**
 * POST /api/config/openrouter/sync
 *
 * Refresh the live OpenRouter chat catalogue: fetch the provider's public model
 * list, run it through the eligibility filter, admit what survives, persist it,
 * and report the funnel that explains every loss.
 *
 * ── THIS ROUTE IS THE MISSING JOIN, AND THAT IS THE WHOLE POINT ─────────────
 * `fetchOpenRouterCatalogue`, `openRouterRecordToSpec` and
 * `setOpenRouterCatalogue` all shipped fully tested with ZERO production
 * callers, so the app offered 3 OpenRouter models out of a catalogue of
 * hundreds. Nothing else in the tree calls the sync; if this handler is deleted
 * the feature silently reverts to that state, which is why the suite asserts on
 * the ROUTE and not merely on the brain function.
 *
 * ── guardConcurrent IS LOAD-BEARING, NOT COPIED FOR SYMMETRY ────────────────
 * A successful sync REPLACES `_openrouterCatalogue` and REBUILDS the dynamic
 * price and free registries wholesale. Mid-ingest that changes what
 * `getProviderInfo` will resolve for the next call and what `chargeForItem`
 * will price the last one at — the same reasoning that put the guard on
 * `/api-keys/model` (a mid-run model change plans the outline on one model and
 * writes Phase-2 batches on another) and on `/api-keys/active`.
 *
 * ── THE KEY GATE IS CONFIG-SCOPED, AND THE KEY IS NEVER SENT ANYWHERE ───────
 * `getApiKeys()`, never `getEffectiveKey()` — the v3.0.13 rule: a provider the
 * user Disconnected in Settings must not be usable, whatever lingers in `.env`.
 * The gate exists because `offerable.openrouter` on GET /api-keys is itself
 * key-gated, so syncing without a saved key would populate state no screen can
 * show.
 *
 * The key is read for TRUTHINESS ONLY and is never passed onward: OpenRouter's
 * `/models` endpoint is public and unauthenticated (verified live 2026-08-27),
 * so no credential enters this code path at all. That is a stronger property
 * than redaction — there is nothing to redact — and the suite asserts it by
 * spying on every outbound request.
 */
/**
 * GET /api/config/models/new — what your providers list that this app has never
 * heard of.
 *
 * ── FREE, AND A FACT RATHER THAN AN ACTION ─────────────────────────────────
 *
 * Every provider endpoint behind this is a LIST endpoint: no tokens, no
 * generation, no charge. Nothing here offers a model, and there is deliberately
 * no companion POST that would: adding a model to the offer table requires a
 * measurement, which is a human act. See `src/brain/model-discovery.js` for the
 * full contract, including why `firstSeen` is sticky and why "not offered"
 * means UNMEASURED rather than worse.
 *
 * A GET, not a POST, because it MUTATES NOTHING a user would notice — the only
 * write is a cache sidecar, which is the same posture as the OpenRouter
 * catalogue's own persistence. `?force=1` bypasses the 24-hour cache; it is
 * still a read, so it stays a GET and is not behind `guardConcurrent` (a
 * discovery check has no interaction with an ingest in flight, and blocking a
 * free read during a long ingest would be an obstruction with no safety value).
 *
 * The response reports PER PROVIDER `connected` and `checked`, and both must be
 * read: `checked: false` with an empty `models` array means WE COULD NOT ASK,
 * which is not the same fact as "nothing new" and must never render as one.
 */
router.get('/models/new', async (req, res) => {
  if (typeof discoveryModule.getNewModels !== 'function') {
    return res.status(500).json({
      error: 'The model discovery check is unavailable in this build. Restart The Curator, then try again.',
    });
  }
  try {
    const force = req.query && (req.query.force === '1' || req.query.force === 'true');
    const out = await discoveryModule.getNewModels({ force });
    res.json({ ok: true, ...out });
  } catch (err) {
    // A whole-check failure is rare — per-provider failures are already caught
    // inside and reported as `checked: false`. Reaching here means the cache
    // layer or the key read failed, which is a real 500 and not a provider
    // problem, so the message says so rather than blaming the provider.
    res.status(500).json({
      error: `The model list could not be checked: ${scrubPaths(String(err && err.message ? err.message : err))}`,
    });
  }
});

/**
 * POST /api/config/models/check   body `{provider}`
 *
 * Ask ONE provider for its current model list and record it, so
 * `catalogueAbsence` — and therefore `liveMissing` on `GET /api-keys`, the
 * ingest pre-spend gate and the qualification preflight — can answer for that
 * provider. Free: all three are list endpoints, no tokens, no generation.
 *
 * ── IT IS READ-ONLY WITH RESPECT TO THE OFFER TABLES, BY CONSTRUCTION ───────
 *
 * This route may NEVER make a model offerable. That is the standing rule
 * `model-discovery.js` opens with — *"a model may not be offered for a feature
 * it has never been measured against"* — and an availability check is precisely
 * the mechanism that would erode it, because the ids it fetches are exactly the
 * ids somebody would be tempted to admit.
 *
 * So: it calls the discovery FETCHERS (which map records to plain
 * `{id,label,contextLength}` rows and admit nothing) and
 * `recordLiveModelListing`, which stores a Set of strings and touches no
 * catalogue, no price registry and no free registry. It never calls
 * `defineOfferableModel`, `setOpenRouterCatalogue` or `syncOpenRouterCatalogue`.
 * The offline suite asserts `listOfferableModels(provider)` is byte-identical
 * across a successful check — the behavioural form of that promise, rather than
 * a source scan for a function name.
 *
 * ── OPENROUTER USES THE RAW CATALOGUE FETCHER, NOT THE DISCOVERY ARM ────────
 *
 * `fetchOpenRouterDiscoveries` deliberately answers a narrower question — which
 * ELIGIBLE ids are not yet offered — so its list is post-filter and would report
 * the ~200 correctly-rejected ids as absent. Availability needs the raw
 * published set, which is what `fetchOpenRouterCatalogue` returns (public GET,
 * no credential sent).
 *
 * ── A FAILED CHECK CHANGES NOTHING AND NEVER THROWS ────────────────────────
 *
 * `liveMissing: null` with an `error` string, HTTP 200. The verdict is the
 * answer, not the transport's status — the same posture as
 * `/api-keys/validate`, and for the same reason: a 502 here lands in the
 * client's generic network-error path and the actionable detail is discarded.
 * Nothing is recorded, so the previously-recorded listing (if any) stands
 * byte-identical, exactly as a failed catalogue sync leaves the catalogue.
 *
 * ── guardConcurrent, and why it belongs here unlike on /api-keys/validate ───
 *
 * This one records process-wide state that the ingest pre-spend gate reads, so
 * a check landing mid-ingest could change what the NEXT item in a running batch
 * is allowed to do. `/api-keys/validate` records nothing, which is why it is
 * deliberately unguarded; the distinction is state, not symmetry.
 */
router.post('/models/check', guardConcurrent('check a provider\'s model list'), async (req, res) => {
  const provider = req.body && req.body.provider;
  if (!knownProvider(provider)) return badProvider(res);

  let keys;
  try { keys = getApiKeys(); } catch (err) {
    return res.status(500).json({ error: `Could not read your saved API keys: ${scrubPaths(String(err && err.message))}` });
  }
  // CONFIG-SCOPED, never getEffectiveKey/.env — the v3.0.13 rule. A provider the
  // user Disconnected in Settings must not be polled with a lingering .env key:
  // they told us to stop using it.
  const KEY_FIELD_BY_PROVIDER = {
    gemini: 'geminiApiKey', anthropic: 'anthropicApiKey', openrouter: 'openrouterApiKey',
  };
  const key = Object.hasOwn(KEY_FIELD_BY_PROVIDER, provider) ? keys[KEY_FIELD_BY_PROVIDER[provider]] : '';
  if (!key) {
    return res.status(400).json({
      error: `No ${provider} key is saved in Settings — connect one before checking its model list.`,
    });
  }

  // The model this check is ABOUT: whatever that provider would actually run.
  // Resolved through the engine's own function so the verdict cannot be about a
  // different model from the one that would spend.
  let chosen = null;
  try { chosen = getDefaultModel(provider); } catch { chosen = null; }

  const fail = (message) => res.json({
    provider,
    checkedAt: new Date().toISOString(),
    source: 'network',
    chosen,
    // NOT false. See liveMissingFor — a failed check has learned nothing.
    liveMissing: null,
    listedCount: null,
    error: message,
  });

  try {
    let ids = [];
    if (provider === 'anthropic') {
      if (typeof discoveryModule.fetchAnthropicModels !== 'function') return fail('This build cannot check the Anthropic model list. Restart The Curator, then try again.');
      ids = (await discoveryModule.fetchAnthropicModels(key)).map(m => m.id);
    } else if (provider === 'gemini') {
      if (typeof discoveryModule.fetchGeminiModels !== 'function') return fail('This build cannot check the Gemini model list. Restart The Curator, then try again.');
      ids = (await discoveryModule.fetchGeminiModels(key)).map(m => m.id);
    } else {
      const records = await fetchOpenRouterCatalogue({});
      ids = (Array.isArray(records) ? records : [])
        .filter(r => r && typeof r.id === 'string')
        .map(r => r.id);
    }

    const checkedAt = new Date().toISOString();
    const recorded = typeof llmModule.recordLiveModelListing === 'function'
      ? llmModule.recordLiveModelListing(provider, ids, { checkedAt, source: 'network' })
      : { recorded: false, count: 0 };
    // AN EMPTY LIST IS A FAILURE, NOT AN ANSWER — the same sharp edge
    // `syncOpenRouterCatalogue` documents. A provider publishing genuinely zero
    // models is not a state that exists; a body we misread is, and recording it
    // would report every model the user owns as removed.
    if (!recorded.recorded) {
      return fail(`${provider} returned no models, so nothing was checked. Your model list is unchanged.`);
    }

    res.json({
      provider,
      checkedAt,
      source: 'network',
      chosen,
      liveMissing: liveMissingFor(provider, chosen),
      listedCount: recorded.count,
    });
  } catch (err) {
    // scrubPaths: a transport error can carry a local path, and this body is
    // rendered in Settings and pasted into bug reports.
    return fail(`${provider} could not be reached, so nothing was checked: ${scrubPaths(String((err && err.message) || err))}`);
  }
});

router.post('/openrouter/sync', guardConcurrent('refresh the OpenRouter model catalogue'), async (_req, res) => {
  try {
    const keys = getApiKeys();
    if (!keys.openrouterApiKey) {
      return res.status(400).json({
        error: 'No OpenRouter key is saved in Settings — connect one before refreshing the model list.',
      });
    }
  } catch (err) {
    return res.status(500).json({ error: `Could not read your saved API keys: ${err.message}` });
  }

  if (typeof llmModule.syncOpenRouterCatalogue !== 'function') {
    // Same degradation posture as the namespace import at the top of this file:
    // a missing export must produce a real message, never a bare 500.
    return res.status(500).json({
      error: 'Refreshing the OpenRouter model list is unavailable in this build. Restart The Curator, then try again.',
    });
  }

  try {
    const r = await llmModule.syncOpenRouterCatalogue();
    res.json({
      ok: true,
      syncedAt: r.syncedAt,
      total: r.total,
      eligible: r.eligible,
      admitted: r.admitted,
      refused: r.refused,
      // Models the provider lists that we have already hand-measured, so the
      // fetched copy is dropped in favour of the measured one. Reported so the
      // arithmetic on screen adds up without calling our own defaults refused.
      superseded: Number.isFinite(r.superseded) ? r.superseded : 0,
      // False means "this session only" — the models work now but a restart
      // loses them. Surfaced rather than swallowed so the UI can say so.
      persisted: r.persisted !== false,
      funnel: Array.isArray(r.funnel) ? r.funnel : [],
    });
  } catch (err) {
    // A FAILED SYNC HAS ALREADY LEFT THE PREVIOUS CATALOGUE INTACT — nothing is
    // replaced until fetch AND build have both succeeded — so the message says
    // so. Without that sentence a user reads a red error beside a still-working
    // model list and cannot tell which of the two to believe.
    const msg = (err && err.message) ? String(err.message) : 'Unknown error';
    const status = (err && (err.code === 'OPENROUTER_EMPTY_CATALOGUE'
                         || err.code === 'OPENROUTER_NO_ELIGIBILITY'))
      ? 502
      : (Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? 502 : 500);
    res.status(status).json({
      error: msg,
      // The catalogue that is still loaded, so the UI never has to guess whether
      // the failure cost the user their models.
      unchanged: true,
      ...(typeof llmModule.getOpenRouterCatalogueMeta === 'function'
        ? { catalogue: llmModule.getOpenRouterCatalogueMeta() }
        : {}),
    });
  }
});

// ── On-wiki model qualification ─────────────────────────────────────────────

/**
 * Shared preflight for both qualification routes.
 *
 * Every clause is a refusal the user can act on, and the ORDER is chosen so the
 * cheapest and most likely failure is reported first.
 *
 * THE DOMAIN IS VALIDATED BY MEMBERSHIP, NOT BY A REGEX. `wikiPath`/`rawPath`
 * build their paths with a bare `path.join(getDomainsDir(), domain, ...)`, so a
 * `domain` of `../..` would escape. `listDomains()` is the same chokepoint
 * health.js uses (`assertDomain`), and membership in a directory listing is a
 * stronger guarantee than any pattern.
 */
async function preflightQualify(body) {
  const provider = 'openrouter';
  const modelId = body && typeof body.model === 'string' ? body.model : '';
  const domain = body && typeof body.domain === 'string' ? body.domain : '';

  if (!modelId) return { error: 'model is required.', status: 400 };
  // `domain` is OPTIONAL and is resolved below — an earlier version required it
  // here, which made every call from the Settings picker (which sends only a
  // model) fail with "domain is required". Found by driving the real UI, not by
  // reading: the two halves were each correct and disagreed about the contract.

  // CONFIG-SCOPED, never getEffectiveKey/.env — the v3.0.13 rule. A provider the
  // user Disconnected in Settings must not be usable, whatever lingers in .env,
  // and `offerable.openrouter` is gated the same way, so a probe without a saved
  // key would measure a model no screen can offer.
  let keys;
  try { keys = getApiKeys(); } catch (err) {
    return { error: `Could not read your saved API keys: ${err.message}`, status: 500 };
  }
  if (!keys.openrouterApiKey) {
    return { error: 'No OpenRouter key is saved in Settings — connect one before testing a model.', status: 400 };
  }

  // ── THE MODEL MUST BE ELIGIBLE RIGHT NOW ─────────────────────────────────
  // Not "was in some catalogue once". A measurement of a model we do not offer
  // could never be acted on, so taking the user's money and an hour of their
  // time to produce one would be dishonest. Never echoes the caller's string
  // back: this repo has a recorded log-forgery finding from doing exactly that.
  if (!llmModule.isOfferableModel(provider, modelId)) {
    return {
      error: `That model is not in your current OpenRouter model list. Refresh the list in Settings, then try again.`,
      status: 400,
    };
  }

  // ── A MODEL THE PROVIDER NO LONGER LISTS IS REFUSED BEFORE THE FIRST CALL ─
  // Nine runs at up to 120 s each against an id that cannot answer is the worst
  // available outcome of this feature: it costs the user real time, and every
  // run fails, and `summariseRuns` would then file the account/catalogue refusal
  // as `DEFECT_OBSERVED` — a measurement recorded AGAINST A MODEL for something
  // that is not the model's fault, which then suppresses it from the build lane.
  //
  // Placed AFTER the offerability check and BEFORE the already-measured check so
  // the cheapest and likeliest refusals still report first. It only fires on a
  // POSITIVE `missing` verdict: an unchecked provider (`null`) falls through and
  // the run proceeds, because "we could not check" may not become a refusal.
  if (typeof llmModule.catalogueAbsence === 'function'
      && llmModule.catalogueAbsence(provider, modelId) === 'missing') {
    return {
      error: `OpenRouter no longer lists "${modelId}", so there is nothing to measure. ` +
             'Refresh the model list in Settings — if it is still absent, the model has been withdrawn.',
      code: 'MODEL_GONE',
      status: 400,
    };
  }

  // Measuring a model we have ALREADY hand-measured, or one already in the build
  // lane, is spending for nothing — our verdict governs either way (see
  // isLocallyQualified). Refuse rather than let it run and then quietly not count.
  if (llmModule.isBuildLaneModel(provider, modelId)
      && typeof llmModule.isLocallyQualified === 'function'
      && !llmModule.isLocallyQualified(provider, modelId)) {
    return {
      error: `"${modelId}" is already measured for building your knowledge — there is nothing to test.`,
      status: 400,
    };
  }

  let domains;
  try { domains = await listDomains(); } catch (err) {
    return { error: `Could not read your domains: ${err.message}`, status: 500 };
  }
  if (!domains.length) {
    return { error: 'You have no domains yet, so there is no wiki to measure a model against.', status: 400 };
  }

  // ── THE DOMAIN IS OPTIONAL, AND THE DEFAULT IS THE BIGGEST WIKI ──────────
  // A measurement is only worth what its prompt is worth, and the prompt is
  // ~99% the user's own index and slug inventory. Measuring against a nearly
  // empty domain produces exactly the toy probe `docs/model-lifecycle.md`
  // forbids. So when the caller does not name one we pick the domain with the
  // LARGEST index.md — the cheapest available proxy for "most realistic
  // prompt", one stat() per domain rather than a full assembly each.
  //
  // Deliberately NOT `getDefaultDomain()`: that setting means "which domain do
  // MCP write tools assume", which is a different question and is frequently a
  // small scratch domain.
  const chosen = domain || await largestDomainByIndex(domains);
  if (!domains.includes(chosen)) {
    return { error: 'Unknown domain.', status: 404 };
  }

  return { provider, modelId, domain: chosen, apiKey: keys.openrouterApiKey };
}

/**
 * The domain whose index.md is largest. Ties break by name so two calls agree.
 * An unreadable domain counts as 0 rather than failing the request — one bad
 * folder must not make the feature unreachable.
 */
async function largestDomainByIndex(domains) {
  let best = domains[0];
  let bestSize = -1;
  for (const d of domains) {
    let size = 0;
    try { size = (await fsStat(path.join(wikiPath(d), 'index.md'))).size; } catch { size = 0; }
    if (size > bestSize || (size === bestSize && d.localeCompare(best) < 0)) { best = d; bestSize = size; }
  }
  return best;
}

/**
 * Turn a prompt-assembly failure into a message the user can act on.
 *
 * `QUALIFY_NO_SOURCE` and `QUALIFY_DOMAIN_TOO_THIN` are REFUSALS BY DESIGN, not
 * errors: they are how the module keeps its central promise that the probe uses
 * a REAL prompt. Both already carry a full explanation, so they pass through
 * verbatim at 400. Anything else is a genuine failure and gets a 500.
 */
function qualifyPromptStatus(err) {
  return (err && (err.code === 'QUALIFY_NO_SOURCE' || err.code === 'QUALIFY_DOMAIN_TOO_THIN')) ? 400 : 500;
}

/**
 * Store a finished qualification, EXCEPT where storing it would destroy better
 * evidence than it carries.
 *
 * ── THE DEFECT ──────────────────────────────────────────────────────────────
 *
 * `runs` on this endpoint clamps to `[1, QUALIFY_DEFAULT_RUNS]`, the store keeps
 * exactly ONE record per model id (`_localQualifications.set`), and
 * `isPassingRecord` needs `runsCompleted >= QUALIFY_MIN_RUNS` — which is 9. So
 * `{"runs": 3}` spent real money on a measurement that could never qualify AND
 * OVERWROTE a stored 9-run pass, silently demoting a model out of the build
 * lane. The user paid twice: once for the nine runs, once for the three that
 * destroyed them.
 *
 * ── WHY THE GUARD IS HERE AND NOT A 400 ON `runs < QUALIFY_MIN_RUNS` ────────
 *
 * Refusing short runs would contradict the contract this feature is built on.
 * `openrouter-qualify.js` states it in its own words: *"FEWER RUNS ARE RECORDED
 * BUT QUALIFY NOTHING. A 2-run record is a real measurement of something (the
 * plumbing works, the model answered) and is displayed honestly with its run
 * count; it simply does not satisfy `isPassingRecord`."* A short run is a
 * legitimate, cheaper thing to ask for. What is not legitimate is letting it
 * erase a longer one.
 *
 * The precedent is thirty lines below, in this same handler, in the same words:
 * a cancelled run is not stored because *"persisting it would overwrite a real
 * earlier measurement with a stub — losing evidence the user already paid for"*.
 * This is that rule applied to the case that reaches it through a body field
 * rather than through a closed connection.
 *
 * ── THE RULE, AND WHAT IT DELIBERATELY DOES NOT BLOCK ───────────────────────
 *
 * A stored PASSING record is never replaced by one with FEWER completed runs.
 * That is the whole rule, and it is stated in runs rather than in outcomes so
 * that a full-length run showing a DEFECT still lands: **equal** run counts
 * overwrite. Demotion on real evidence must stay possible — the asymmetry this
 * feature rests on is that a false acceptance is worse than a false rejection,
 * and blocking a 9-run defect report would invert it.
 *
 * A refused store is REPORTED, never silent: the `stored` field carries
 * `{stored: false, reason}` and the SSE `stored` frame already forwards it, so
 * the caller learns that its short run measured something and changed nothing.
 */
export function storeQualification(record) {
  if (typeof llmModule.recordLocalQualification !== 'function') {
    return { stored: false, reason: 'unavailable in this build' };
  }
  const existing = typeof llmModule.getLocalQualification === 'function'
    ? llmModule.getLocalQualification(record && record.modelId)
    : null;
  const existingPasses = existing
    && typeof llmModule.isPassingRecord === 'function'
    && llmModule.isPassingRecord(existing);
  if (existingPasses) {
    const wasRuns = Number(existing.runsCompleted);
    const nowRuns = Number(record && record.runsCompleted);
    if (Number.isFinite(wasRuns) && Number.isFinite(nowRuns) && nowRuns < wasRuns) {
      return {
        stored: false,
        reason: `kept the existing ${wasRuns}-run measurement, which qualifies this model; `
              + `a ${nowRuns}-run test cannot qualify anything and would have replaced it. `
              + `Run the full ${QUALIFY_MIN_RUNS}-run test to change the stored result.`,
        keptExisting: true,
        existingRuns: wasRuns,
      };
    }
  }
  return llmModule.recordLocalQualification(record);
}

/**
 * GET /api/config/openrouter/qualify/estimate?model=<id>&domain=<name>
 *
 * FREE. No network, no LLM, no spend — it assembles the real prompt from the
 * user's own wiki (read-only) and reports what a run would cost in TIME and in
 * MONEY. This is the app's established confirm-before-spend pattern (Health
 * scans and the ingest queue both do it) and it is more load-bearing here than
 * in either, because the cost that hurts is measured in minutes.
 *
 * NOT guarded by guardConcurrent, deliberately: it is a read-only estimate, and
 * refusing it mid-ingest would deny the user the one screen that tells them what
 * a run would cost — the same reasoning `/api-keys/validate` is exempted on.
 */
router.get('/openrouter/qualify/estimate', async (req, res) => {
  const pre = await preflightQualify({ model: req.query.model, domain: req.query.domain });
  // `code` is forwarded when the preflight set one (today: MODEL_GONE). It was
  // being dropped, which is this repo's named defect — a consumer silently
  // losing a field the producer honestly computed — and it is the field a client
  // needs in order to offer "refresh the model list" rather than a generic retry.
  if (pre.error) return res.status(pre.status).json({ error: pre.error, ...(pre.code ? { code: pre.code } : {}) });

  let prompt;
  try {
    prompt = await assembleProbePrompt(pre.domain);
  } catch (err) {
    return res.status(qualifyPromptStatus(err)).json({ error: err.message, code: err.code || null });
  }

  const runs = QUALIFY_DEFAULT_RUNS;
  // ── FREE AND UNPRICED ARE ASKED SEPARATELY, AND IN THIS ORDER ────────────
  // `getModelPrice` returns null for a FREE model BY DESIGN, so reading price
  // first would report every free model as "cost unknown" — which is the exact
  // defect v3.15.0 found on Health's spend button, where the one model whose
  // cost is known exactly was the one labelled unknown.
  const isFree = typeof llmModule.isFreeModel === 'function'
    ? llmModule.isFreeModel(pre.modelId) : false;
  const price = (!isFree && typeof llmModule.getModelPrice === 'function')
    ? llmModule.getModelPrice(pre.modelId) : null;

  const estimate = estimateQualification({ prompt, runs, modelId: pre.modelId, isFree, price });
  res.json({
    ok: true,
    ...estimate,
    domain: pre.domain,
    sourceName: prompt.sourceName,
    indexChars: prompt.indexChars,
    entityCount: prompt.entityCount,
    conceptCount: prompt.conceptCount,
    // The record this run would REPLACE, if any — so the confirm can say "you
    // already measured this on 28 Aug" rather than letting a user pay twice.
    existing: typeof llmModule.getLocalQualification === 'function'
      ? llmModule.getLocalQualification(pre.modelId)
      : null,
  });
});

/**
 * POST /api/config/openrouter/qualify   (SSE: start | run | done | error)
 *
 * Measure one model against the user's own wiki and store the result.
 *
 * ── guardConcurrent IS LOAD-BEARING ─────────────────────────────────────────
 * A completed run can promote a model into the BUILD LANE, which changes what
 * `resolveProviderDefault` returns for every subsequent ingest, Health scan and
 * Compile call. That is the same hazard `/api-keys/model` is guarded for — a
 * mid-run change plans an outline on one model and writes Phase-2 batches on
 * another — reached through a different door. It also spends the user's key
 * concurrently with whatever is already spending it.
 *
 * ── IT DOES *NOT* registerWrite, AND THAT IS DELIBERATE ────────────────────
 * The probe writes NO wiki page: it assembles a prompt read-only and calls a
 * model. Registering it would hold the process-wide write gate for up to an
 * hour, blocking Sync, Update and Delete — a far worse outcome than the risk it
 * would remove. The accepted consequence is named rather than hidden: a user who
 * starts an ingest during a probe may 429 it, and a 429 is recorded as
 * NOT_MEASURED, which is neither a defect nor a pass.
 *
 * ── CANCELLATION IS A FEATURE, NOT A NICETY ────────────────────────────────
 * Measured per-call latency ranges from 38 s to 382 s, so nine runs is anywhere
 * from ~6 minutes to ~57. A user who cannot abort a run they started by accident
 * will kill the server instead, and this app has a documented history of a stuck
 * operation reading as "my click didn't register". Closing the SSE connection
 * aborts the in-flight call and settles the run as CANCELLED — which is stored
 * as its own outcome and NEVER as a model defect.
 */
/**
 * The qualify stream's `error` frame. Translated at the exit like every other
 * SSE frame: a raw provider or fs text becomes the plain sentence, the raw
 * text the (sanitised) detail. An existing code is never replaced; a miss
 * keeps the old text, home paths scrubbed.
 */
function qualifyErrorFrame(err) {
  const u = toUserError(err, { area: 'ai' });
  return {
    type: 'error',
    error: u ? u.error : scrubPaths((err && err.message) || 'Unknown error'),
    ...(u && u.detail ? { detail: u.detail } : {}),
    code: (err && err.code) || (u && u.code) || null,
  };
}
export const __qualifyErrorFrameForTest = qualifyErrorFrame;

router.post('/openrouter/qualify', guardConcurrent('test a model on your knowledge'), async (req, res) => {
  const pre = await preflightQualify(req.body || {});
  // `code` is forwarded when the preflight set one (today: MODEL_GONE). It was
  // being dropped, which is this repo's named defect — a consumer silently
  // losing a field the producer honestly computed — and it is the field a client
  // needs in order to offer "refresh the model list" rather than a generic retry.
  if (pre.error) return res.status(pre.status).json({ error: pre.error, ...(pre.code ? { code: pre.code } : {}) });

  const runs = Number.isFinite(Number(req.body && req.body.runs))
    ? Math.max(1, Math.min(QUALIFY_DEFAULT_RUNS, Math.trunc(Number(req.body.runs))))
    : QUALIFY_DEFAULT_RUNS;

  let prompt;
  try {
    prompt = await assembleProbePrompt(pre.domain);
  } catch (err) {
    return res.status(qualifyPromptStatus(err)).json({ error: err.message, code: err.code || null });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  const send = (event) => {
    res.write(`event: ${event.type}\n`);
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  // The client hanging up IS the cancel. There is no separate cancel endpoint,
  // and that is the simpler contract: the connection carrying the progress is
  // the connection that owns the run, so there is no id to get wrong and no way
  // for a cancel to land on somebody else's run.
  const controller = new AbortController();
  let clientGone = false;
  req.on('close', () => { clientGone = true; controller.abort(); });

  try {
    const { record } = await qualifyModel({
      modelId: pre.modelId,
      domain: pre.domain,
      apiKey: pre.apiKey,
      runs,
      prompt,
      signal: controller.signal,
      onProgress: send,
      // EXPLICIT, from the route, rather than left to a default several layers
      // down. The adapter's own default is the 600 s PRODUCTION ceiling, which
      // put a 90-minute worst case behind one click with nothing bounding the
      // whole operation. See QUALIFY_CALL_TIMEOUT_MS / QUALIFY_DEADLINE_MS.
      timeoutMs: QUALIFY_CALL_TIMEOUT_MS,
      deadlineMs: QUALIFY_CALL_TIMEOUT_MS * runs,
    });

    // ── A RUN THAT MEASURED NOTHING IS NOT STORED ───────────────────────────
    // A cancelled run measured nothing conclusive, and persisting it would
    // overwrite a real earlier measurement with a stub — losing evidence the
    // user already paid for, to record that they changed their mind.
    //
    // EXTENDED to every `NOT_MEASURED_*` abort, which is the same argument with
    // the same force: a 401, a 402, a withdrawn model or an elapsed deadline
    // told us nothing about this model, and writing that over an earlier real
    // record destroys evidence to store a non-result. `isPassingRecord` would
    // refuse such a record anyway, so the effect is purely to protect what is
    // already on disk.
    //
    // ⚠ A BURN ABORT IS STILL STORED, DELIBERATELY. `ABORTED_REASONING_BURN` and
    // `ABORTED_BUDGET_EXHAUSTION` carry no `NOT_MEASURED_` prefix because they
    // ARE measurements — the model spent its whole output budget on reasoning,
    // three runs running. That is exactly the defect this feature exists to
    // catch, and refusing to persist it would throw away the finding.
    let stored = null;
    const measuredNothing = typeof record.aborted === 'string'
      && record.aborted.startsWith('NOT_MEASURED_');
    if (!record.cancelled && !measuredNothing) {
      stored = storeQualification(record);
    }

    if (!clientGone) {
      send({
        type: 'stored',
        record,
        stored,
        // Recomputed through the REAL gate rather than re-derived from the
        // counts here: one definition of "may this build", read by the UI and by
        // the pin route alike, so the button the user sees next cannot disagree
        // with the server about whether it will be accepted.
        qualifies: typeof llmModule.isLocallyQualified === 'function'
          ? llmModule.isLocallyQualified(pre.provider, pre.modelId)
          : false,
      });
    }
  } catch (err) {
    if (!clientGone && !isCancelledError(err)) {
      send(qualifyErrorFrame(err));
    }
  } finally {
    res.end();
  }
});

// ── Key validation ──────────────────────────────────────────────────────────

/**
 * How long we wait on the upstream key-check before giving up. A hung TCP
 * connection must not hold an Express handler open indefinitely — the app is
 * single-process and this route is reachable from a Settings click.
 */
const KEY_VALIDATION_TIMEOUT_MS = 10_000;

/**
 * Turn an OpenRouter `GET /api/v1/key` outcome into the verdict this route
 * returns. PURE — takes an HTTP status and an already-parsed body, touches no
 * network, no config, and never sees the key.
 *
 * Extracted rather than inlined for two reasons, both about proof:
 *
 *  1. It makes every branch testable OFFLINE with no credential and no live
 *     provider. The alternative on offer was an env var that redirects the
 *     upstream URL at a test stub — which is a credential-exfiltration
 *     primitive in production (any process that can set an env var could point
 *     the user's key at a host it controls) and was deliberately NOT shipped.
 *  2. It is where the no-leak property lives: `payload` is read for FOUR
 *     numeric/boolean fields and nothing else, and every message is a fixed
 *     literal keyed off `status`. The upstream `error.message` is never read,
 *     so there is no path by which a hostile or buggy upstream can get text of
 *     its choosing into our response — the shape v2.8.0 had to add a redactor
 *     for, closed here by construction instead.
 *
 * Classification is STRUCTURAL (on the numeric status, which OpenRouter also
 * mirrors into `error.code`), never a substring match on a message — this
 * repo's `/\b429\b/` once matched its own prose about "429 characters".
 *
 * `valid` is deliberately TRI-STATE: true / false / null. `null` means "we
 * could not find out" (rate-limited, upstream broken, unreadable), which is a
 * different fact from "this key is bad" and must not be rendered as one.
 * 402 reports valid:TRUE with a warning — the key authenticated; the ACCOUNT is
 * out of credit, and telling the user their key is wrong would send them to
 * regenerate a perfectly good one.
 *
 * @param {number} status  HTTP status from the upstream call.
 * @param {*}      payload Parsed JSON body, or undefined if it did not parse.
 */
export function summariseOpenRouterKeyCheck(status, payload) {
  if (status === 401 || status === 403) {
    return {
      valid: false, reason: 'invalid_key',
      error: 'OpenRouter rejected this key. Check it was pasted in full — keys start with "sk-or-v1-" — ' +
             'and that it has not been revoked at openrouter.ai/keys.',
    };
  }
  if (status === 402) {
    return {
      valid: true, reason: 'no_credits',
      warning: 'This key works, but the account has no remaining credit. Even free models are refused ' +
               'while the balance is negative. Top up at openrouter.ai/credits.',
    };
  }
  if (status === 429) {
    return {
      valid: null, reason: 'rate_limited',
      error: 'OpenRouter is rate-limiting this key right now, so it could not be checked. Try again shortly.',
    };
  }
  if (status < 200 || status >= 300) {
    return {
      valid: null, reason: 'upstream_error',
      error: `OpenRouter returned ${status} — this is an OpenRouter-side problem, not a key problem. Try again shortly.`,
    };
  }
  if (payload === undefined) {
    return {
      valid: null, reason: 'bad_response',
      error: 'OpenRouter returned a response we could not read. Try again shortly.',
    };
  }

  // Documented shape is { data: { limit, limit_remaining, usage, is_free_tier } }.
  // Read defensively and NORMALISE TO null rather than to 0: `limit: null` from
  // OpenRouter means "no cap on this key", and rendering that as 0 would tell
  // the user their key is exhausted. Absent-vs-zero is the v3.14.0 rule
  // (reported or absent, never inferred) applied to somebody else's payload.
  const d = (payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object')
    ? payload.data : {};
  const num = v => (typeof v === 'number' && Number.isFinite(v)) ? v : null;

  return {
    valid: true,
    isFreeTier:     typeof d.is_free_tier === 'boolean' ? d.is_free_tier : null,
    limit:          num(d.limit),
    limitRemaining: num(d.limit_remaining),
    usage:          num(d.usage),
  };
}

/**
 * POST /api/config/api-keys/validate — check a provider key WITHOUT spending
 * anything.
 *
 * Body: { provider: 'openrouter', apiKey?: '<key>' }
 *   apiKey omitted/empty -> validates the key already resolved for that
 *   provider (config, then .env), so this doubles as a "is my saved key still
 *   good?" probe. Supplying one lets Settings verify a key BEFORE saving it,
 *   the same server-proxy shape as sharedbrain's /validate-pat: the key travels
 *   browser -> localhost -> provider once and is NEVER persisted here.
 *
 * ── Why this exists for OpenRouter and not the other two ────────────────────
 * OpenRouter publishes `GET /api/v1/key`, an authenticated endpoint that
 * returns the key's own limits and usage and costs ZERO tokens. Gemini and
 * Anthropic have no equivalent, which is why System Check verifies those by
 * making one deliberately tiny LLM call (~$0.0001) behind an explicit
 * cost-confirm. A free, zero-token check is strictly better where one exists,
 * so this route refuses the other two providers by name and points at the
 * surface that does handle them, rather than silently doing nothing.
 *
 * ── The verdict is a 200 body, not an HTTP error ─────────────────────────────
 * A rejected key means THIS route worked and the answer is "no". Returning 401
 * would be a lie about our own API and, worse, would land in the frontend's
 * generic network-error path where the actionable detail is discarded. Same
 * posture as /api/sharedbrain/validate-pat, deliberately.
 *
 * ── No key bytes may leave this handler ─────────────────────────────────────
 * Every message below is a FIXED literal chosen by HTTP status. The upstream
 * error body is never read and never echoed, even in part. That is not
 * fastidiousness: v2.8.0 found a GitHub error body echoing a credential-shaped
 * string back at us, and shipped `sanitizeDetail()` to redact token prefixes
 * before truncation. Mapping status -> literal removes the need for a redactor
 * at all, and matches the spec's rule that OpenRouter errors are classified
 * STRUCTURALLY (error.code is numeric and equals the HTTP status) and never by
 * substring — this repo's own `/\b429\b/` once matched its own prose.
 *
 * ── DELIBERATELY NOT guardConcurrent — do not "fix" this by symmetry ─────────
 * Every OTHER route on this path carries guardConcurrent, so the missing one
 * here reads like an oversight. It is not. That guard exists to stop a CONFIG
 * MUTATION landing mid-write (a provider or model swap re-resolves what an
 * in-flight ingest is billed to — the v3.6.0 class). This route mutates
 * nothing: it makes one read-only, zero-token call and writes no state, so
 * there is nothing for an in-flight ingest to be corrupted by.
 *
 * Guarding it would be actively harmful. A 409 here fires precisely when a
 * multi-phase ingest is running, i.e. exactly when a user is most likely to be
 * asking "is my key the problem?" — refusing the diagnostic at the moment it
 * is needed. The house already settled this shape twice:
 * `POST /api/sharedbrain/validate-pat` and `POST /api/diagnostics/live` both
 * take a credential and/or hit the network and carry NO concurrency guard.
 *
 * POST (not GET) is still load-bearing and must stay: the server's
 * cross-origin guard only inspects mutating verbs, so a GET here would be
 * reachable from any web page the user has open.
 */
router.post('/api-keys/validate', async (req, res) => {
  const { provider, apiKey } = req.body || {};
  if (!knownProvider(provider)) return badProvider(res);

  if (provider !== 'openrouter') {
    return res.status(400).json({
      error: `${provider} keys cannot be checked for free. Use Settings → System Check → ` +
             'Verify AI connection, which confirms the key with one tiny AI call.',
    });
  }

  let key;
  if (apiKey === undefined || apiKey === null || apiKey === '') {
    key = getEffectiveKey('openrouter');
    if (!key) {
      return res.status(400).json({
        error: 'No OpenRouter key is configured — paste one to test it, or save one first.',
      });
    }
  } else {
    if (typeof apiKey !== 'string') {
      return res.status(400).json({ error: 'apiKey must be a string' });
    }
    key = apiKey.trim();
    // Length bounds only. OpenRouter documents the `sk-or-v1-` prefix but not
    // the length or charset, so refusing on a guessed format would reject
    // legitimate future keys. The upstream endpoint IS the format authority;
    // these bounds exist only to stop a megabyte of junk becoming an outbound
    // header. Same 20..400 window sharedbrain's PAT validator uses.
    if (key.length < 20 || key.length > 400) {
      return res.status(400).json({ error: 'apiKey does not look like an OpenRouter key (expected 20-400 characters)' });
    }
  }

  let r;
  try {
    r = await fetch('https://openrouter.ai/api/v1/key', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${key}`,
        'User-Agent': 'the-curator-key-validator',
      },
      signal: AbortSignal.timeout(KEY_VALIDATION_TIMEOUT_MS),
    });
  } catch {
    // Deliberately swallowing the caught error rather than reporting it. A
    // fetch/abort error carries no diagnostic a user can act on beyond "we
    // couldn't reach it", and not touching it is the strongest possible
    // guarantee that nothing derived from the request can reach the response.
    return res.json({
      ok: true, provider: 'openrouter', valid: null,
      reason: 'unreachable',
      error: 'Could not reach OpenRouter (network error or timeout). Check your connection and try again.',
    });
  }

  // Body is parsed ONLY for a 2xx — an error body is never read, let alone
  // echoed (see summariseOpenRouterKeyCheck). `undefined` signals unreadable.
  let payload;
  if (r.ok) {
    try { payload = await r.json(); } catch { payload = undefined; }
  }

  res.json({ ok: true, provider: 'openrouter', ...summariseOpenRouterKeyCheck(r.status, payload) });
});

// ── Update ──────────────────────────────────────────────────────────────────

/**
 * Compare two dotted version strings. >0 if `a` is newer, <0 if older, 0 if
 * equal OR UNCOMPARABLE.
 *
 * This is a deliberate, byte-for-byte port of `compareSemver` in
 * `src/public/next/views/settings.js`. The two MUST agree, because /next
 * applies its own local-ahead guard on top of this route's verdict and a
 * disagreement would produce a UI that contradicts itself — so the algorithm
 * is copied rather than re-derived. (It is not imported: that file is browser
 * ESM served to the client and this is a server route; the ~20 lines are
 * cheaper than a shared browser/server module for one function. The guard
 * suite asserts the two implementations agree on a shared table.)
 *
 * "Uncomparable collapses to 0" is the fail-safe direction: a positive result
 * SUPPRESSES the update offer, so guessing "local is newer" from a string we
 * could not parse would hide a real, wanted update. Falling to 0 leaves the
 * pre-existing commit comparison in charge — i.e. the old behaviour.
 *
 * Only the numeric core is compared, so a pre-release suffix (the retired
 * `3.0.1-beta.27` line) makes the cores equal and returns 0.
 */
/**
 * The parse half of `compareSemver`, LIFTED OUT rather than copied.
 *
 * It was an inner arrow function until the installer update path needed to ask
 * a question `compareSemver` structurally cannot answer: *is this version
 * string comparable at all?* The comparator collapses UNPARSEABLE and EQUAL to
 * the same `0` — deliberately, and the reasoning is directly below — so a
 * caller that needs "we cannot compare these" as a distinct outcome from "they
 * are the same" has to see the parse itself. That is this repo's own rule that
 * a fact and its ABSENCE are never the same value (v3.15.0), applied to the
 * comparator rather than around it.
 *
 * Lifted, NOT duplicated: a second copy of a version parser is the shape that
 * produced the two-copies-of-a-money-constant finding in v3.27.0.
 * `compareSemver`'s BEHAVIOUR is unchanged by the extraction, and that is
 * proven rather than asserted — `scripts/test-update-installer.js` §2 runs
 * HEAD's comparator and this one over the same matrix and requires every cell
 * to agree.
 *
 * Returns `number[]` (1–4 numeric segments) or `null`.
 */
export function parseVersionCore(v) {
  if (typeof v !== 'string') return null;
  const core = v.trim().split('-')[0].split('+')[0];
  const parts = core.split('.');
  if (parts.length === 0 || parts.length > 4) return null;
  const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : NaN));
  return nums.some(Number.isNaN) ? null : nums;
}

/** True when `parseVersionCore` can read this string — i.e. when a comparison
 *  against it MEANS something. The only honest way to tell `compareSemver`'s
 *  "equal" apart from its "I could not parse that". */
export function isComparableVersion(v) {
  return parseVersionCore(v) !== null;
}

export function compareSemver(a, b) {
  const parse = parseVersionCore;
  const av = parse(a), bv = parse(b);
  if (!av || !bv) return 0;
  const len = Math.max(av.length, bv.length);
  for (let i = 0; i < len; i++) {
    const x = av[i] || 0, y = bv[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

/**
 * The update verdict, as a pure function — DOM-free, fetch-free, exported so
 * the guard suite executes it directly instead of asserting on the shape of
 * the source that calls it (v3.0.17's rule).
 *
 * ── The bug this fixes ───────────────────────────────────────────────────
 *
 * This route used to compute `const versionDiffers = latest !== current` — a
 * PLAIN INEQUALITY, which is true in BOTH directions. A checkout whose local
 * version is AHEAD of the published one (a release committed but not yet
 * pushed — the maintainer's own routine state) therefore reported
 * `updateAvailable: true`, and the button behind that verdict runs
 * `git reset --hard origin/main`: a DOWNGRADE, offered as an update.
 *
 * `/next` added a client-side guard for exactly this (`classifyUpdate`'s
 * 'local-ahead' arm). The pre-redesign shell (`/old`, `src/public/app.js`,
 * deleted in v3.41.0 — `/old` now just redirects to `/`) had NO guard at
 * all — it read `data.updateAvailable` and offered the button. So the
 * verdict was wrong at source and only one of the two frontends papered
 * over it.
 *
 * ── Why the commit comparison is subordinated rather than kept ───────────
 *
 * `commitsDiffer` alone is the LEGITIMATE case that must keep working: same
 * version, new commits on main, so pull them. But when the local version is
 * strictly newer, the commits differ BY CONSTRUCTION (that is what being
 * ahead means), so leaving `|| commitsDiffer` in place would have left the
 * defect fully intact in the exact state that triggers it. `localAhead`
 * therefore vetoes, and only there.
 *
 * ── Why `versionDiffers` is not simply `cmp < 0` ────────────────────────
 *
 * `compareSemver` returns 0 for EQUAL **and** for UNCOMPARABLE, and those are
 * different facts. A first draft used `cmp < 0` alone; a 24-cell A/B against
 * the pre-change expression then showed **12** cells changing rather than the
 * 6 that were intended. The extra six were `nightly` vs `3.25.0`, and
 * `3.0.1-beta.27` vs `3.0.1`, with matching or unknown commits: the old code
 * offered an update (the strings differ) and the draft SUPPRESSED it. That is
 * the harmful direction — hiding a real, wanted update behind a version string
 * the comparator could not parse.
 *
 * So an uncomparable-or-equal pair falls back to the ORIGINAL string
 * inequality. With that, the A/B changes exactly the six local-ahead cells and
 * nothing else. (Both of those inputs are near-unreachable in production —
 * `current` and `latest` both come from a `package.json` — but "unreachable"
 * is not a reason to ship the wrong fallback direction.)
 *
 * `localAhead` is returned rather than folded away because `updateAvailable:
 * false` now covers two different situations — "you are current" and "you are
 * ahead of what is published" — and a client that cannot tell them apart
 * would report the second as the first.
 */
/**
 * Do two abbreviated commit ids name the same commit?
 *
 * v3.99.3. `git rev-parse --short HEAD` picks its own length, and git lengthens
 * it as a repository grows (a user's install printed `a3360697`), while the
 * remote id is always cut to 7 (`a336069`). Comparing the two strings with
 * `!==` then reported an update forever, and "Install update" could never
 * clear it. Two ids name the same commit when one is a prefix of the other and
 * the shorter has at least 7 characters (git never abbreviates below 7 by
 * default); exact equality still counts at any length.
 */
export function sameCommit(a, b) {
  const x = String(a || '').trim().toLowerCase();
  const y = String(b || '').trim().toLowerCase();
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 7 && long.startsWith(short);
}

export function decideUpdateAvailable({ current, latest, localCommit, remoteCommit }) {
  const cmp = compareSemver(current, latest);
  const localAhead = cmp > 0;
  const versionDiffers = cmp < 0 || (cmp === 0 && latest !== current);
  const commitsDiffer = Boolean(localCommit && remoteCommit && !sameCommit(localCommit, remoteCommit));
  return {
    updateAvailable: !localAhead && (versionDiffers || commitsDiffer),
    localAhead,
    versionDiffers,
    commitsDiffer,
  };
}

// ── The download-installer update path (bundle installs) ───────────────────
//
// ── THE DEFECT THIS EXISTS FOR ─────────────────────────────────────────────
//
// A user who installed the DMG clicked Settings → "Check for updates" and got
// a RED status box reading:
//
//     Couldn’t check for updates
//     Cannot check for updates in this build of The Curator (Packaged app).
//     This install does not have the "canSelfUpdateViaGit" capability.
//
// — because `updateCheckHandler` refused on the capability and `/next`'s
// `classifyUpdate` maps any `error` field to its failure box. So the app both
// looked broken and named an internal identifier at the user. That is the
// whole reason this arm is written; it is not a new feature so much as the
// missing other half of the v3.26.0 fork.
//
// ── WHAT IT DELIBERATELY DOES NOT DO ───────────────────────────────────────
//
// It does not download and it does not install. electron-updater / Squirrel.Mac
// need the paid Apple Developer enrolment and a signed, notarized app, and
// neither exists — the first DMGs ship with auto-update DISABLED by decision.
// There is therefore no half-wired field here for a downloader to fill in
// later: the contract is "tell the user, and open the page".
//
// ── WHY THE `latest` RELEASE IS NOT `/releases/latest` ─────────────────────
//
// GitHub's `/releases/latest` returns the newest release that is neither a
// draft nor a PRE-RELEASE. Measured against the live API on 2026-08-31:
//
//     GET /releases/latest   ->  v3.9.0   prerelease:false   assets: []
//     GET /releases          ->  5 releases; exactly ONE carries a .dmg:
//                                v3.30.0  prerelease:TRUE    2 assets
//
// So `/releases/latest` would have (a) compared a v3.30.0 DMG user against
// v3.9.0 and told them they were AHEAD of the published version, forever, and
// (b) if it had ever offered anything, pointed them at a release page with
// nothing to download. The feature would have been dead on arrival, and dead
// in the silent direction.
//
// The selection rule is therefore: **the newest release that actually carries
// an installer asset**, pre-release or not. That is the question the user is
// asking — *what is the newest version I can install?* — and the pre-release
// status is DISCLOSED in the UI rather than hidden, because today the only way
// to have the Mac app at all is an unsigned preview build. When signed stable
// DMGs start shipping they become the newest installable release on their own,
// with no code change here.
//
// A release with no installer asset is skipped rather than reported: there is
// nothing for the user to do with it. Drafts are filtered defensively — an
// unauthenticated request cannot see them anyway.
//
// ── THE RELEASE CHANNEL ────────────────────────────────────────────────────
//
// `stable` is the only channel this build defines and it maps to a git BRANCH,
// which means nothing to a release listing. The resolved channel name is
// carried on the wire so the answer stays inspectable, and `getReleaseRef()`
// is called for the same fail-safe resolution the git arm gets — but the
// selection rule above is channel-independent today. THE DAY A SECOND CHANNEL
// EXISTS, THIS IS ONE OF THE TWO SITES THAT MUST GAIN A BRANCH (the other is
// the `git fetch` refspec, whose trap is written up in src/brain/config.js).
// `scripts/test-update-installer.js` §7 fails if `releaseChannelNames()` ever
// returns more than one name without this site changing.

/** Where the release listing is read from. One call, unauthenticated, no user
 *  data of any kind — not in a header, not in a query string. The newest
 *  installable release is selected by SEMVER over the page rather than by
 *  trusting the listing's order.
 *
 *  WHY 10 (v4.2.2; it was 30, GitHub's default). Every release from v4.1.0 on
 *  carries 35 assets (three installers, three stable-name copies, and the GPL
 *  source of every copyleft part of the bundled MinGit), so on 2026-11-27 the
 *  30-release page measured 663,656 bytes uncompressed (46,504 gzipped) and
 *  10 releases 534,156 (38,672). The listing is newest-CREATED first, and the
 *  page only has to hold ONE release carrying an installer for this platform.
 *  Nothing non-installable sits on top in practice: a rehearsal tag
 *  (`vX.Y.Z-wintest.N`) publishes nothing (the desktop-dmg.yml gate), a draft
 *  is invisible to this unauthenticated call, and every published release
 *  from v3.89.1 to v4.2.1 carries both Mac DMGs (v4.0.0 on, the Windows EXE
 *  too). So 10 is wrong only after ten CONSECUTIVE releases that each lost
 *  this platform's installer, and then the answer is the honest "no
 *  installable build", never an older version offered as the newest.
 *  `scripts/test-update-release-read.js` §4 pins that page arithmetic. */
export const RELEASES_API_URL =
  'https://api.github.com/repos/talirezun/the-curator/releases?per_page=10';

/** Where the user is sent when there is nothing more specific to open. */
export const RELEASES_PAGE_URL = 'https://github.com/talirezun/the-curator/releases';

/** A fixed, content-free User-Agent. GitHub's API requires one; this carries no
 *  version, no hostname and nothing else that could identify an install. */
export const RELEASES_USER_AGENT = 'the-curator-update-check';

/** How long to wait for GitHub to ANSWER (connect + status + headers) before
 *  calling it unreachable. */
export const RELEASES_TIMEOUT_MS = 8000;

/** How long the BODY may take once GitHub has answered (v4.2.2). Before, the
 *  8 s budget above bounded the headers AND the body together, and a body cut
 *  off by it made `response.json()` throw, which was reported as "not in the
 *  expected form" (owner, 2026-11-27, gone on retry). Headers arriving prove
 *  GitHub is reachable; what is left is a download of ~40 KB gzipped, which a
 *  slow or waking link can stretch, so it gets its own, longer budget rather
 *  than the remainder of the first one. Worst case 8 + 15 = 23 s, which the
 *  shell's own wait (`UPDATE_CHECK_TIMEOUT_MS`, desktop/lib/update-check.js)
 *  must exceed — scripts/test-desktop-menu.js pins that. */
export const RELEASES_BODY_TIMEOUT_MS = 15000;

/**
 * Read GitHub's release list: the ONE network read both the update-check route
 * and the desktop resolver (desktop/lib/update-release.js) make, so the two can
 * never classify the same failure differently (v4.2.2).
 *
 * Two budgets on one AbortController: `headersMs` until `fetch` resolves, then
 * a fresh `bodyMs` for reading the body. A caller's own `signal` (the desktop
 * updater's Cancel) aborts either phase.
 *
 * Returns `{ ok: true, payload }` or `{ ok: false, kind, response? }` where
 * `kind` is:
 *   'network'  fetch itself failed or timed out: GitHub was never heard from
 *   'http'     GitHub answered, not 2xx (`response` is carried for the status
 *              and the rate-limit headers)
 *   'body'     GitHub answered 2xx but the body could not be read or parsed:
 *              aborted, timed out, cut off, or not JSON. A NETWORK-class
 *              failure — the same request usually succeeds on retry
 *   'shape'    the body parsed, and it is not a release list (not an array)
 *
 * The caught errors are deliberately not read: nothing in them is actionable
 * and not touching them keeps anything derived from the request out of every
 * response.
 */
export async function fetchReleaseList(fetchImpl, opts = {}) {
  const headersMs = Number.isFinite(opts.headersMs) ? opts.headersMs : RELEASES_TIMEOUT_MS;
  const bodyMs = Number.isFinite(opts.bodyMs) ? opts.bodyMs : RELEASES_BODY_TIMEOUT_MS;
  const controller = new AbortController();
  const signal = opts.signal ? AbortSignal.any([controller.signal, opts.signal]) : controller.signal;
  let timer = null;
  const arm = (ms, what) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      try { controller.abort(new DOMException(`the release list's ${what} took longer than ${ms} ms`, 'TimeoutError')); }
      catch { /* ignore */ }
    }, ms);
    if (timer && typeof timer.unref === 'function') timer.unref();
  };
  try {
    arm(headersMs, 'answer');
    let response;
    try {
      response = await fetchImpl(RELEASES_API_URL, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': RELEASES_USER_AGENT },
        signal,
      });
    } catch {
      return { ok: false, kind: 'network' };
    }
    if (!response || !response.ok) return { ok: false, kind: 'http', response: response || null };
    arm(bodyMs, 'download');
    let payload;
    try {
      if (typeof response.json !== 'function') return { ok: false, kind: 'body' };
      payload = await response.json();
    } catch {
      // AbortError / TimeoutError (a budget ran out, or Cancel), TypeError
      // ("terminated": the connection dropped mid-body), SyntaxError (a body
      // cut short, or not JSON at all). Never 'shape': nothing parsed.
      return { ok: false, kind: 'body' };
    }
    if (!Array.isArray(payload)) return { ok: false, kind: 'shape' };
    return { ok: true, payload };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** What counts as "you can install this" ON A MAC. Unchanged since the Mac
 *  app shipped; it is also the list every platform other than win32 uses, so
 *  a caller that passes no platform (or an unknown one) gets exactly the
 *  answer it got before the Windows app existed. */
export const INSTALLER_ASSET_EXTENSIONS = Object.freeze(['.dmg']);

/** What counts as "you can install this" ON WINDOWS: the NSIS setup program
 *  (`TheCurator-X.Y.Z-x64-Windows-Setup.exe`). Its `.exe.sha256` sidecar and
 *  any `.exe.blockmap` do not end in `.exe` and so never count. */
export const WIN32_INSTALLER_ASSET_EXTENSIONS = Object.freeze(['.exe']);

/**
 * Pure. Which installer extensions a platform can use.
 *
 * WHY THE PLATFORM IS AN ARGUMENT, NOT A UNION LIST. Adding `.exe` to one
 * shared list would have offered a Mac a release whose DMG job failed but
 * whose Windows build uploaded; the Mac's download then fails with
 * `no-asset-for-arch`. The reverse (a Windows app offered a DMG-only
 * release) is the same defect. So a release counts only if it carries an
 * installer FOR THIS PLATFORM.
 *
 * Only `'win32'` changes the answer. Everything else, including `undefined`
 * and `'linux'` (CI), keeps the Mac list: byte-identical to before.
 */
export function installerExtensionsFor(platform) {
  return platform === 'win32' ? WIN32_INSTALLER_ASSET_EXTENSIONS : INSTALLER_ASSET_EXTENSIONS;
}

/**
 * Pure. The release's assets that are installers for `platform`, as the RAW
 * asset objects GitHub sent (name, size, browser_download_url, digest), in
 * the listing's order. The one definition of "an installer asset", shared by
 * the picker below and by whatever downloads the file, so the two can never
 * disagree about which file a release offers. Junk members are skipped.
 */
export function installerAssetsFor(release, platform) {
  const assets = release && Array.isArray(release.assets) ? release.assets : [];
  const exts = installerExtensionsFor(platform);
  return assets.filter((a) => {
    const name = a && typeof a.name === 'string' ? a.name.toLowerCase() : '';
    return exts.some((ext) => name.endsWith(ext));
  });
}

function hasInstallerAsset(release, platform) {
  return installerAssetsFor(release, platform).length > 0;
}

/** `v3.30.0` → `3.30.0`. A leading `v` is the only thing stripped; anything
 *  else is handed to the comparator as-is so an odd tag surfaces as
 *  "not comparable" rather than being silently coerced. */
export function versionFromTag(tagName) {
  if (typeof tagName !== 'string') return null;
  const t = tagName.trim();
  if (!t) return null;
  return /^v\d/.test(t) ? t.slice(1) : t;
}

/**
 * Pure. Given whatever GitHub returned, pick the newest release the user could
 * actually install, or `null`.
 *
 * Defensive about the shape at every step (rule: an unexpected response
 * degrades, it never throws): a non-array, a member that is not an object, a
 * missing `assets`, a missing `tag_name` and a missing `html_url` are all just
 * "not a candidate".
 *
 * Ordering is by SEMVER, not by the listing's order or by `published_at`.
 * GitHub does return newest-first, but a re-published or back-dated release
 * would then decide which version the user is offered, and the listing's order
 * is not part of any contract worth depending on. Ties (identical comparable
 * cores) keep the earlier entry, i.e. GitHub's own newest-first order.
 * A release whose tag is not comparable can still WIN if nothing comparable
 * exists — the caller reports that as a distinct "cannot compare" outcome
 * rather than as "up to date".
 */
export function pickInstallableRelease(releases, opts) {
  if (!Array.isArray(releases)) return null;
  // `opts.platform`: see installerExtensionsFor. Absent = the Mac answer.
  const platform = opts && typeof opts === 'object' ? opts.platform : undefined;
  const candidates = [];
  for (const r of releases) {
    if (!r || typeof r !== 'object') continue;
    if (r.draft === true) continue;
    if (!hasInstallerAsset(r, platform)) continue;
    const version = versionFromTag(r.tag_name);
    if (!version) continue;
    candidates.push({
      version,
      tagName: String(r.tag_name),
      prerelease: r.prerelease === true,
      name: typeof r.name === 'string' && r.name ? r.name : String(r.tag_name),
      url: typeof r.html_url === 'string' && /^https:\/\/github\.com\//.test(r.html_url)
        ? r.html_url
        : RELEASES_PAGE_URL,
      publishedAt: typeof r.published_at === 'string' ? r.published_at : null,
    });
  }
  if (candidates.length === 0) return null;
  const comparable = candidates.filter((c) => isComparableVersion(c.version));
  const pool = comparable.length ? comparable : candidates;
  let best = pool[0];
  for (const c of pool.slice(1)) {
    if (compareSemver(c.version, best.version) > 0) best = c;
  }
  return best;
}

/**
 * Pure. The verdict for the installer path.
 *
 * NOT `decideUpdateAvailable`, and the difference is the point. That function
 * has a commit dimension and a deliberate STRING-INEQUALITY fallback for
 * uncomparable versions, because on the git path an uncomparable pair still
 * has `commitsDiffer` to fall back on and suppressing the offer would hide a
 * real update. Here there are no commits and the offer is a DOWNLOAD LINK, so
 * a string inequality would happily present a sideways move (`3.30.0` vs
 * `3.30.0-rc1`, equal cores, different strings) as an update.
 *
 * So this path has THREE outcomes rather than two, and they never share
 * wording downstream:
 *
 *   comparable:false          we cannot tell — a release exists, its version
 *                             cannot be read
 *   updateAvailable:true      a newer installable version exists
 *   localAhead:true           you are running something newer than anything
 *                             published; nothing to install
 *   otherwise                 you are on the newest installable version
 */
export function decideInstallerUpdate({ current, latest }) {
  const comparable = isComparableVersion(current) && isComparableVersion(latest);
  if (!comparable) {
    return { comparable: false, updateAvailable: false, localAhead: false };
  }
  const cmp = compareSemver(current, latest);
  return { comparable: true, updateAvailable: cmp < 0, localAhead: cmp > 0 };
}

/**
 * Pure. Turn an upstream failure into `{ status, body }`.
 *
 * Every arm here carries a `reason` code AND a sentence the user can act on,
 * and NONE of them can be mistaken for "you are up to date": the body has an
 * `error` field, which is what both frontends key their failure box on, and
 * carries no `updateAvailable` at all rather than a reassuring `false`.
 */
export function classifyReleaseFailure(kind, statusCode, headers) {
  const get = (h) => {
    if (!headers) return null;
    if (typeof headers.get === 'function') return headers.get(h);
    return headers[h] ?? null;
  };
  if (kind === 'network') {
    return {
      status: 502,
      body: {
        error: 'Could not reach GitHub to check for a new version. Check your internet connection and try again.',
        reason: 'unreachable',
      },
    };
  }
  if (kind === 'http') {
    // GitHub answers an exhausted unauthenticated quota with 403 (older) or
    // 429 (newer) AND `x-ratelimit-remaining: 0`. The remaining header is what
    // separates it from an ordinary refusal, so it is read rather than assumed
    // from the status code alone.
    const remaining = get('x-ratelimit-remaining');
    if ((statusCode === 403 || statusCode === 429) && String(remaining) === '0') {
      return {
        status: 502,
        body: {
          error: 'GitHub is rate-limiting update checks from this network. It clears within an hour — ' +
                 'try again later, or check the releases page directly.',
          reason: 'rate-limited',
          releasesPageUrl: RELEASES_PAGE_URL,
        },
      };
    }
    return {
      status: 502,
      body: {
        error: `GitHub answered ${statusCode} when asked for the release list. Try again later, ` +
               'or check the releases page directly.',
        reason: 'http-error',
        releasesPageUrl: RELEASES_PAGE_URL,
      },
    };
  }
  if (kind === 'body') {
    // v4.2.2. GitHub answered, and the list did not arrive in full (a budget
    // ran out, the connection dropped, or what arrived does not parse). A
    // network-class failure: it says try again, never "not in the expected
    // form", which before this release was the sentence for a cut-off body.
    return {
      status: 502,
      body: {
        error: 'The release list from GitHub did not arrive in full — the connection was slow or dropped. ' +
               'Check your internet connection and try again.',
        reason: 'download-interrupted',
      },
    };
  }
  return {
    status: 502,
    body: {
      error: 'GitHub’s release list could not be read — the response was not in the expected form. ' +
             'Check the releases page directly.',
      reason: 'unexpected-response',
      releasesPageUrl: RELEASES_PAGE_URL,
    },
  };
}

/**
 * The `updateStyle: 'download-installer'` arm of `GET /api/config/update-check`.
 *
 * Read-only, one unauthenticated network call, no subprocess, no write. Split
 * out as its own function rather than inlined so the guard suite can drive it
 * without going anywhere near the git arm.
 */
async function installerUpdateCheck(res, deps) {
  const fetchImpl = (deps && deps.fetch) || defaultFetch;
  const { channel } = (deps && deps.releaseRef) || getReleaseRef();
  // The platform this install runs on decides which releases count (see
  // installerExtensionsFor). `deps.platform` is the test seam, null in
  // production. Not echoed on the wire: the response stays byte-identical.
  const platform = (deps && deps.platform) || process.platform;

  let current;
  try {
    current = JSON.parse(readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8')).version;
  } catch (err) {
    return res.status(500).json({ error: err.message, reason: 'local-version-unreadable' });
  }

  // One read, shared with the desktop resolver (fetchReleaseList above). The
  // caught errors inside it are deliberately not read, let alone echoed: they
  // carry nothing a user can act on, and not touching them is the strongest
  // guarantee nothing derived from the request reaches the response. Same
  // rule as the OpenRouter key validator above. `deps.releaseTimeouts` is the
  // test seam for the two budgets ({ headersMs, bodyMs }); null in production.
  const read = await fetchReleaseList(fetchImpl, (deps && deps.releaseTimeouts) || {});
  if (!read.ok) {
    const r = read.response;
    const f = read.kind === 'http'
      ? classifyReleaseFailure('http', r && r.status, r && r.headers)
      : classifyReleaseFailure(read.kind);
    return res.status(f.status).json({ ...f.body, current, updateStyle: 'download-installer', channel });
  }
  const payload = read.payload;

  const release = pickInstallableRelease(payload, { platform });

  // NOT an error, and NOT "you are up to date": no installable build has been
  // published at all. Three different facts, three different answers.
  if (!release) {
    return res.json({
      current,
      latest: null,
      updateAvailable: false,
      localAhead: false,
      comparable: false,
      noInstallableRelease: true,
      updateStyle: 'download-installer',
      channel,
      releaseUrl: RELEASES_PAGE_URL,
      releasesPageUrl: RELEASES_PAGE_URL,
      releaseName: null,
      prerelease: false,
      publishedAt: null,
      localCommit: null,
      remoteCommit: null,
    });
  }

  const verdict = decideInstallerUpdate({ current, latest: release.version });
  return res.json({
    current,
    latest: release.version,
    updateAvailable: verdict.updateAvailable,
    localAhead: verdict.localAhead,
    comparable: verdict.comparable,
    noInstallableRelease: false,
    updateStyle: 'download-installer',
    channel,
    releaseUrl: release.url,
    releasesPageUrl: RELEASES_PAGE_URL,
    releaseName: release.name,
    releaseTag: release.tagName,
    prerelease: release.prerelease,
    publishedAt: release.publishedAt,
    // Explicitly null rather than absent: `/next` renders a commit pair when
    // the versions match, and an ABSENT field and a null one read the same to
    // it — but a future client should see that this path has no commit
    // dimension at all, rather than infer it from a missing key.
    localCommit: null,
    remoteCommit: null,
  });
}

/** GET /api/config/update-check — compare local vs remote version AND git commit
 *
 * FORKED on `canSelfUpdateViaGit` (see src/brain/install-mode.js). The repo arm
 * below is the pre-fork body, unchanged — the capability check is an EARLY
 * RETURN above it, so `git diff -w` on this hunk is pure insertion rather than
 * a reindent. A build that cannot self-update must not report an update as
 * available: the button that would follow cannot work, and the honest answer is
 * "this build updates a different way", not "up to date".
 *
 * `deps` is the test-only seam (see defaultExec/defaultFetch above): null in
 * production, so both `execAsync` and `fetch` resolve exactly as before.
 */
export async function updateCheckHandler(_req, res, deps = null) {
  const caps = (deps && deps.caps) || getCapabilities();
  // FORK ONE — `updateStyle`: how does this install RECEIVE a new version?
  // Checked FIRST, and above the git capability, because it is the question
  // that has an answer for every install form; `canSelfUpdateViaGit` only says
  // what one of them cannot do. In repo mode `updateStyle` is 'git-pull', so
  // control falls straight through and every line below is reached with the
  // same inputs it always was.
  if (caps.updateStyle === 'download-installer') {
    return installerUpdateCheck(res, deps);
  }
  // FORK TWO — unchanged. Still reachable, and still the right answer for an
  // install that can neither pull nor be replaced by an installer (the
  // git-less tarball drop this table exists to make someone decide about).
  if (!caps.canSelfUpdateViaGit) {
    const { status, body } = capabilityRefusal('canSelfUpdateViaGit', 'check for updates', {
      updateAvailable: false,
      hint: 'Packaged builds update through the app’s own updater, not this checkout-only git flow.',
    });
    return res.status(status).json(body);
  }
  const execAsync = (deps && deps.execAsync) || defaultExec;
  const fetch = (deps && deps.fetch) || defaultFetch;
  // The ref this install tracks. `stable` resolves to `main`, so both URLs
  // below are byte-identical to the hardcoded ones they replaced — the
  // acceptance criterion for the release-channel change, pinned by
  // scripts/test-release-channel.js against the literals recorded from the
  // pre-change handler. An absent or unrecognised channel resolves to
  // `stable` inside getReleaseRef, so this line cannot yield an empty or
  // attacker-chosen path segment.
  const { channel, branch } = (deps && deps.releaseRef) || getReleaseRef();
  try {
    const pkg = JSON.parse(readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8'));
    const current = pkg.version;

    // Get local git commit hash
    let localCommit = null;
    try {
      const { stdout } = await execAsync('git rev-parse --short HEAD', { cwd: PROJECT_ROOT, env: SUBPROCESS_ENV });
      localCommit = stdout.trim();
    } catch { /* not a git repo — skip commit comparison */ }

    // Get remote version from GitHub. v4.17.0 gate: no network (offline, a
    // refused or failed answer) is NOT a server error — it answers 200 with a
    // plain sentence and `reason`, the same words as the installer arm
    // (classifyReleaseFailure), and `updateAvailable: false`. Only a fault of
    // THIS install (its package.json unreadable) stays a 500.
    let response = null;
    try {
      response = await fetch('https://raw.githubusercontent.com/talirezun/the-curator/' + branch + '/package.json');
    } catch { response = null; }
    let remote = null;
    if (response && response.ok) { try { remote = await response.json(); } catch { remote = null; } }
    if (!remote || typeof remote.version !== 'string') {
      const f = response && !response.ok ? classifyReleaseFailure('http', response.status, response.headers) : classifyReleaseFailure('network');
      return res.json({ ...f.body, current, latest: null, localCommit, remoteCommit: null, updateAvailable: false, localAhead: false, channel, branch });
    }
    const latest = remote.version;

    // Get remote git commit hash
    let remoteCommit = null;
    try {
      const commitRes = await fetch(
        'https://api.github.com/repos/talirezun/the-curator/commits/' + branch,
        { headers: { 'Accept': 'application/vnd.github.v3.sha' } }
      );
      if (commitRes.ok) {
        const sha = await commitRes.text();
        remoteCommit = sha.trim().slice(0, 7);
      }
    } catch { /* GitHub API unavailable — fall back to version comparison only */ }

    const verdict = decideUpdateAvailable({ current, latest, localCommit, remoteCommit });

    // `channel` and `branch` are ADDITIVE — every field above keeps its name,
    // type and meaning, so a client written before this release reads the same
    // payload it always did. They are here so the resolved channel is
    // INSPECTABLE (a support answer, and the only way to tell "resolved to
    // stable because the key is absent" from "resolved to stable because the
    // key said something this build has never heard of" is to see the resolved
    // value beside the raw file). There is deliberately no control that writes
    // it — see the release-channel block in src/brain/config.js.
    res.json({
      current,
      latest,
      localCommit,
      remoteCommit,
      updateAvailable: verdict.updateAvailable,
      localAhead: verdict.localAhead,
      channel,
      branch,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

router.get('/update-check', (req, res) => updateCheckHandler(req, res));

// ── The IN-APP update path (bundle installs with a desktop updater attached) ─
//
// ── WHAT CHANGED AND WHY ───────────────────────────────────────────────────
//
// v3.31.0 shipped the bundle arm of `GET /update-check` as CHECK-AND-TELL: it
// finds the newest release carrying an installer and opens the download page.
// That was the right call while nothing could download or verify anything. The
// maintainer then updated v3.31.0 -> v3.32.0 by hand and called the experience
// "terrible":
//
//     "update the app in the app itself like it is done for professional apps.
//      When you click update, some progress bar shows that you download the
//      app, and then the app restarts and that's it."
//
// The download / verify / stage / swap / relaunch engine lives in the DESKTOP
// SHELL, not here — it needs Electron's own process, filesystem and relaunch.
// It reaches this process through `src/brain/desktop-host.js`, the plain module
// registry that works because `desktop/main.js` imports `src/server.js` into
// the Electron main process: one Node realm, no IPC. Read that module's header
// before changing anything below.
//
// THIS ROUTE OWNS EXACTLY THREE THINGS and deliberately nothing else:
//   1. the capability fork, so repo mode is untouched;
//   2. the refusals — write-in-flight, no engine attached, nothing staged;
//   3. turning the engine's progress into an SSE stream, and its NAMED
//      failure reasons into sentences a non-developer can act on.
//
// ── THE CONTRACT WITH THE ENGINE ───────────────────────────────────────────
//
// Two hooks, because staging and swapping are different decisions:
//
//   prepareUpdate({ onProgress, signal })
//       Resolves, downloads, verifies and STAGES. Replaces nothing. Resolves
//       {ok:true, token, version, current, bytes, verifiedDigest, prerelease,
//       warning} — or {ok:false, reason, message}. A FAILURE IS A RESOLVED
//       VALUE, not a rejection. A rejection is still handled below, as an
//       engine-contract violation rather than as an expected outcome.
//
//   installUpdate({ token, onProgress }) -> Promise<never>
//       Swaps the staged bundle in and relaunches. Not expected to return.
//
// ── THE TOKEN IS OPAQUE, AND THAT IS A SECURITY PROPERTY ───────────────────
//
// `installUpdate` takes the token `prepareUpdate` produced and NEVER a path.
// This route's caller is a RENDERER: a hook accepting {stagedPath, targetPath}
// would be a "replace any directory with any other" primitive reachable from a
// page. So the token is stored on the job, passed straight back, and NEVER put
// on the wire — `updateJobToWire()`'s allow-list is what enforces that, and the
// suite asserts it. No filesystem path is constructed, logged or rendered
// anywhere on these paths.
//
// ── WHAT `signal` IS FOR, AND WHY IT IS NEVER FIRED HERE ───────────────────
//
// The hook accepts one, so a real AbortSignal is passed rather than undefined,
// and the engine's own guards see a well-formed object. This route NEVER
// aborts it — see the navigate-away argument below. That is a deliberately
// quiescent parameter with its reason written down, not a half-wired cancel:
// there is no cancel, and nothing here pretends otherwise.
//
// SPLITTING THEM IS THE FEATURE, not tidiness. A single hook would make the
// window vanish mid-progress with no way to say "ready — restarting now", and
// would relaunch the app out from under an ingest that started during the
// download. The split lets the second step be re-checked against
// `hasActiveWrites()` at the moment it actually matters.
//
// ── WHY THE CLIENT HANGING UP DOES *NOT* CANCEL ────────────────────────────
//
// `POST /openrouter/qualify` in this same file takes the opposite position —
// "the client hanging up IS the cancel" — and that is right there, because the
// run costs money per call and produces nothing until it finishes.
//
// It would be wrong here. A 140 MB download that dies because the user clicked
// Chat is a worse outcome than one that finishes unwatched: the bytes are free
// to keep, the work is resumable by nobody, and the user asked for it. So the
// stream is a VIEW of the job, not the job itself. Navigating away, or
// reloading the page outright, leaves the download running; `GET
// /update-progress` is how a returning client finds it again.
//
// The consequence is stated rather than hidden: there is no cancel. Adding one
// means an engine-side abort signal, which is the engine's to own.

/** The hook names this route asks `desktop-host.js` for.
 *
 *  CONSTANTS RATHER THAN LITERALS because they are a CONTRACT ACROSS TWO
 *  FILES this route does not own. `getDesktopHook()` returns null for a name
 *  that is not in its own frozen list, so a mismatch fails in the safe
 *  direction — the route refuses with `no-updater`, names it, and points the
 *  user at the download page they have always had. It cannot half-work. */
export const UPDATE_STAGE_HOOK = 'prepareUpdate';
export const UPDATE_APPLY_HOOK = 'installUpdate';

/** The phases the engine may report, in order.
 *
 *  This is the OUTER RING'S SEGMENT LIST as well as a validation set — the UI
 *  renders one segment per phase — so the order is load-bearing and the list is
 *  frozen. An unrecognised phase name is IGNORED rather than displayed: the UI
 *  has one sentence per phase and no sentence for a name nobody wrote, and a
 *  progress display that renders a phase it cannot describe is worse than one
 *  that keeps showing the last phase it could. */
export const UPDATE_PHASES = Object.freeze([
  'resolving', 'downloading', 'verifying', 'staging', 'installing',
]);

/** The `updateStyle` values this file serves through the installer arms.
 *
 *  A LIST rather than an `=== 'download-installer'`, and that is the whole
 *  point: `scripts/test-update-in-app.js` cross-checks it against every
 *  `updateStyle` value in `install-mode.js`'s capability table and fails if a
 *  value exists that NEITHER arm handles. Adding a third install form (a
 *  Homebrew cask, a Windows MSI) then reddens a test here instead of silently
 *  falling through to the git arm, which would run `git reset --hard` in a
 *  packaged app. */
export const INSTALLER_UPDATE_STYLES = Object.freeze(['download-installer']);

/** True when this install receives updates as a downloadable build. */
function usesInstallerUpdates(caps) {
  return INSTALLER_UPDATE_STYLES.includes(caps && caps.updateStyle);
}

/**
 * The failures THIS ROUTE owns, and the sentence each one gets.
 *
 * ── THE ENGINE OWNS ITS OWN COPY, AND THIS TABLE DELIBERATELY DOES NOT ─────
 *
 * `prepareUpdate` resolves `{ok:false, reason, message}` across the reasons
 * enumerated in `UPDATE_FAILURES` in `desktop/lib/update-plan.js`, and
 * `message` is ALREADY a user-facing sentence written by the side that knows
 * what actually happened. This route relays it verbatim. Writing a second
 * sentence per reason here would be a second copy of the same fact, free to
 * drift from the first — the shape this project has paid for twice (five
 * private copies of one scrim value; two copies of a money constant).
 *
 * COUNT THAT TABLE, DO NOT TRUST A NUMBER IN PROSE. This block said "34 named
 * reasons" while it held 36, and so did `test-update-in-app.js`; a figure in a
 * comment is exactly the thing nothing can fail on. What IS enforced is the
 * rule the figure was standing in for — that suite executes both tables and
 * reds if a single reason appears in both.
 *
 * What is left is only what the engine cannot say because it was never
 * reached: the refusals this route makes on its own. Plus one total fallback,
 * for an engine that reports a failure with nothing to say.
 *
 * `reason` is for branching and for logs. It is NOT surfaced to the user — a
 * slug beside a sentence is an internal identifier shown to a person, which is
 * the v3.31.0 defect this whole release exists to undo.
 */
export const UPDATE_FAILURE_COPY = Object.freeze({
  'no-updater': {
    error: 'This build of The Curator has no built-in updater attached, so it cannot install an update for itself.',
    hint: 'Download the installer from the release page and run it — it replaces this copy.',
  },
  'nothing-staged': {
    error: 'There is no downloaded update waiting to be installed.',
    hint: 'Check for updates again to download one.',
  },
});

/**
 * Pure, TOTAL. `(reason, engineMessage?)` -> `{ reason, error, hint }`.
 *
 * The engine's `message` wins whenever there is one, which is every failure
 * that actually reached the engine. The fallback covers the rest and says the
 * two things true of every `prepareUpdate` failure by construction: nothing
 * was replaced, and there is another way to get the update.
 *
 * `reason` is echoed on the wire — for the client's branching and for logs,
 * never for display — and an unrecognised code is echoed rather than flattened
 * to "unknown", so a fact and its absence stay different values.
 */
export function updateFailureCopy(reason, engineMessage) {
  const code = typeof reason === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(reason) ? reason : 'unknown';
  const msg = typeof engineMessage === 'string' && engineMessage.trim() ? engineMessage.trim() : null;
  if (msg) {
    return {
      reason: code,
      error: msg,
      hint: 'You can also download the installer from the release page and run it yourself.',
    };
  }
  const known = Object.hasOwn(UPDATE_FAILURE_COPY, code) ? UPDATE_FAILURE_COPY[code] : null;
  if (known) return { reason: code, error: known.error, hint: known.hint };
  return {
    reason: code,
    error: 'The update stopped before it finished, and nothing was replaced — this copy of The Curator still works.',
    hint: 'Try again, or download the installer from the release page and run it yourself.',
  };
}

/**
 * Pull a named reason off whatever the engine rejected with, WITHOUT ever
 * reading its message.
 *
 * Not reading `err.message` is the point, and it is the same discipline
 * `installerUpdateCheck`'s network catch already applies in this file: an
 * exception message can carry an absolute path, a temp directory, a URL with a
 * token in it, or a Node errno string, and none of that is something a user can
 * act on. The engine's whole contract is that failures are NAMED; a rejection
 * with no name is itself a fact worth reporting as `unknown` rather than
 * papering over with the raw text.
 */
export function reasonFromError(err) {
  if (err && typeof err === 'object' && typeof err.reason === 'string') return err.reason;
  return 'unknown';
}

/**
 * Pure. Normalise one `onProgress` payload from the engine into the four
 * fields the wire carries, or `null` if it says nothing usable.
 *
 * ── WHY `percent` IS COMPUTED HERE AND NOT TRUSTED ─────────────────────────
 *
 * The engine may send `percent`, or bytes, or both. Bytes are the measurement;
 * a percent without bytes behind it is a claim. So when both byte counts are
 * present the percent is DERIVED from them and any supplied percent is
 * discarded — two numbers on screen that disagree is worse than one.
 *
 * ── WHY AN UNKNOWN TOTAL PRODUCES `percent: null`, NOT 0 ───────────────────
 *
 * A server that omits `content-length` is common. `percent: 0` would render as
 * a bar sitting at the far left for two minutes — indistinguishable from a
 * hang, which is the exact report this app has already had (v3.0.17, ingest
 * Phase 1). `null` is a different fact and the UI renders it as a different
 * thing: bytes received, no proportion claimed.
 */
export function normaliseUpdateProgress(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const phase = UPDATE_PHASES.includes(raw.phase) ? raw.phase : null;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
  const receivedBytes = num(raw.receivedBytes);
  const totalBytes = num(raw.totalBytes) || null;   // 0 total is "unknown", not "empty"
  let percent = null;
  if (receivedBytes !== null && totalBytes) {
    percent = Math.max(0, Math.min(100, (receivedBytes / totalBytes) * 100));
  } else if (typeof raw.percent === 'number' && Number.isFinite(raw.percent)) {
    percent = Math.max(0, Math.min(100, raw.percent));
  }
  if (phase === null && receivedBytes === null && percent === null) return null;
  return { phase, receivedBytes, totalBytes, percent };
}

// ── The job record ─────────────────────────────────────────────────────────
//
// Module-level and process-local, exactly like `src/brain/ingest-activity.js`:
// it dies with the process, which is correct because the thing it describes
// dies with the process too. It is deliberately NOT persisted — a staged
// bundle that survived a restart would be a claim this route cannot verify.
//
// ONE JOB AT A TIME, because there is one app to replace.
let updateJob = null;

/** Explicit ALLOW-LIST, never a spread — the v3.3.0 `toWire()` rule. The job
 *  never holds anything but these fields today, and the allow-list is what
 *  keeps that true after somebody stashes an error object on it. */
function updateJobToWire(job) {
  if (!job) return null;
  return {
    state: job.state,
    phase: job.phase,
    receivedBytes: job.receivedBytes,
    totalBytes: job.totalBytes,
    percent: job.percent,
    version: job.version,
    prerelease: job.prerelease,
    warning: job.warning,
    startedAt: job.startedAt,
    reason: job.reason,
    error: job.error,
    hint: job.hint,
    // `token` is ABSENT, and its absence is the security property this
    // allow-list exists for. Do not add it.
  };
}

/** TEST-ONLY. Clears the job so a suite can drive the refusing arm and the
 *  running arm in the same process, in either order. Same rationale as
 *  `__resetDesktopHost()`: the only thing it can achieve in production is a
 *  fresh start, which is the fail-safe direction. */
export function __resetUpdateJob() { updateJob = null; }

/**
 * GET /api/config/update-progress — what the in-app updater is doing.
 *
 * READ-ONLY, in-memory, no lock, no filesystem, no network. Deliberately NOT
 * behind `guardConcurrent` and NOT registered as a write, for the reason
 * `src/routes/ingest.js` records about `GET /activity` and this file records
 * about `/validate-key`: a 409 here would fire precisely when a write IS in
 * progress, which is exactly the moment someone is asking "is my update still
 * going?".
 *
 * THIS IS THE ANSWER TO "what if they navigate away". The stream is a view;
 * this is how a client that lost the view — switched section, switched tab,
 * reloaded the page — finds the job again.
 *
 * ── `updaterAttached` IS NOT DECORATION ────────────────────────────────────
 *
 * It is the only way the UI can know whether to offer a BUTTON that installs
 * or the LINK that has always opened the download page. Without it the app
 * would have to show a button, POST, and discover from a 501 that this build
 * has no engine — i.e. advertise an action it cannot perform, which is the
 * exact defect v3.31.0 was written to fix, wearing the opposite hat.
 *
 * It reports a BOOLEAN and never the hook, matching `describeDesktopHost()`'s
 * own wire-safety rule. It is derived live rather than cached, because a shell
 * may register after the server starts (see desktop-host.js's ordering note).
 */
router.get('/update-progress', (_req, res) => {
  res.json({
    ok: true,
    updaterAttached: typeof getDesktopHook(UPDATE_STAGE_HOOK) === 'function',
    job: updateJobToWire(updateJob),
  });
});

/**
 * The `download-installer` arm of `POST /api/config/update`. SSE.
 *
 * Events (this list is the documentation in `docs/api-reference.md`, and the
 * suite asserts the route emits these and ONLY these — the compile route once
 * documented a `wait` event it has never emitted, and that is the mistake this
 * comment exists to not repeat):
 *
 *   progress  { type, phase, receivedBytes, totalBytes, percent }
 *   staged    { type, version }
 *   error     { type, reason, error, hint }
 *
 * There is no `done`. "Staged" is not "done" — the bundle is verified and
 * sitting beside the running app, and NOTHING HAS BEEN REPLACED. Calling it
 * `done` would be the same collapse of two facts into one word that this file
 * refuses everywhere else; `POST /update/apply` is the step that finishes.
 */
async function installerUpdateApply(res, deps) {
  const busy = (deps && deps.hasActiveWrites) || hasActiveWrites;
  const updating = (deps && deps.isUpdateInProgress) || isUpdateInProgress;
  const hook = (deps && Object.hasOwn(deps, 'prepareUpdateHook'))
    ? deps.prepareUpdateHook
    : getDesktopHook(UPDATE_STAGE_HOOK);

  // Refusals FIRST, all as plain JSON, all before a single SSE header is sent.
  // Once `flushHeaders()` has run the status code is spent and every refusal
  // has to be expressed inside the stream, where the client's `res.ok` check
  // has already passed — the failure shape src/routes/ingest.js warns about in
  // its own error middleware.
  //
  // ONE CHECK FOR TWO REFUSALS, and it is the SHARED `conflictResponse` rather
  // than a hand-rolled 409 — which `scripts/test-route-write-guards.js`
  // enforces over this whole file, and is right to: a refusal that looks
  // different from every other refusal in the app is one the frontend has to
  // learn separately. `conflictResponse` already words the two cases
  // differently on its own (it reads the update flag), so "a write is running"
  // and "an update is already running" arrive as different sentences without
  // this route choosing either.
  if (busy() || updating()) {
    const { status, body } = conflictResponse('update the app');
    return res.status(status).json({ ...body, reason: updating() ? 'already-running' : 'write-in-flight' });
  }
  if (typeof hook !== 'function') {
    // NOT a fallback, and not a dead end either. `desktop-host.js`'s no-fallback
    // rule forbids quietly doing something else; it does not forbid telling the
    // user the thing that has always worked. This is v3.31.0's check-and-tell
    // behaviour, surfaced as a named refusal instead of silence.
    const copy = updateFailureCopy('no-updater');
    return res.status(501).json({
      ...copy,
      refused: 'updater_unavailable',
      updateStyle: 'download-installer',
      releasesPageUrl: RELEASES_PAGE_URL,
    });
  }

  // Same flag the git arm sets: an ingest arriving during the download is
  // refused with a clear 409 rather than racing a process that is about to be
  // replaced. Cleared in `finally` on every path.
  beginUpdate();

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  const send = (event) => {
    if (res.writableEnded) return;
    res.write(`event: ${event.type}\n`);
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  updateJob = {
    state: 'running',
    phase: 'resolving',
    receivedBytes: null,
    totalBytes: null,
    percent: null,
    version: null,
    prerelease: false,
    warning: null,
    startedAt: Date.now(),
    reason: null,
    error: null,
    hint: null,
    // OPAQUE, and absent from `updateJobToWire()`'s allow-list on purpose. See
    // the token block in this file's header: it is the engine's handle on the
    // staged bundle, and it must never be reachable from a renderer.
    token: null,
  };

  // DELIBERATELY NO `req.on('close')` HANDLER. See the header block above: the
  // stream is a view of the job, not the job. A closed connection stops the
  // writes (via `res.writableEnded`) and changes nothing else.
  // Passed so the hook's `{onProgress, signal}` destructure sees a real signal.
  // NEVER aborted here — see the header. Held in a const so the intent is
  // visible at the call site rather than inferred from an inline expression.
  const abort = new AbortController();

  try {
    const result = await hook({
      signal: abort.signal,
      onProgress: (raw) => {
        const p = normaliseUpdateProgress(raw);
        if (!p) return;
        // An unrecognised phase leaves the previous one standing rather than
        // blanking it — a display with no sentence for what it is showing is
        // worse than one showing the last phase it could describe.
        if (p.phase) updateJob.phase = p.phase;
        updateJob.receivedBytes = p.receivedBytes;
        updateJob.totalBytes = p.totalBytes;
        updateJob.percent = p.percent;
        send({
          type: 'progress',
          phase: updateJob.phase,
          receivedBytes: updateJob.receivedBytes,
          totalBytes: updateJob.totalBytes,
          percent: updateJob.percent,
        });
      },
    });

    // A FAILURE IS A RESOLVED VALUE on this contract, not a rejection. Checked
    // for `ok === false` explicitly rather than for falsiness: an engine that
    // resolved `undefined` is a contract violation, not a success, and the
    // arm below must catch it rather than reporting a staged update that does
    // not exist.
    if (!result || result.ok !== true) {
      const copy = updateFailureCopy(result && result.reason, result && result.message);
      updateJob.state = 'failed';
      updateJob.reason = copy.reason;
      updateJob.error = copy.error;
      updateJob.hint = copy.hint;
      send({ type: 'error', ...copy });
      return;
    }
    updateJob.state = 'staged';
    updateJob.phase = 'staging';
    updateJob.version = typeof result.version === 'string' ? result.version : null;
    updateJob.prerelease = result.prerelease === true;
    updateJob.warning = typeof result.warning === 'string' && result.warning ? result.warning : null;
    updateJob.token = result.token ?? null;
    send({
      type: 'staged',
      version: updateJob.version,
      prerelease: updateJob.prerelease,
      warning: updateJob.warning,
      // NO TOKEN, no path, no digest. The client has no use for any of them
      // and each one is a handle it should not be able to hold.
    });
  } catch (err) {
    // A REJECTION IS AN ENGINE-CONTRACT VIOLATION on this contract, not an
    // expected outcome — failures are supposed to arrive as resolved values.
    // Still handled, because a route that crashes on an unexpected throw
    // leaves the user on a progress ring that will never move again.
    const copy = updateFailureCopy(reasonFromError(err));
    updateJob.state = 'failed';
    updateJob.reason = copy.reason;
    updateJob.error = copy.error;
    updateJob.hint = copy.hint;
    send({ type: 'error', ...copy });
  } finally {
    endUpdate();
    res.end();
  }
}

/**
 * POST /api/config/update/apply — swap the staged bundle in and relaunch.
 *
 * ── WHY THIS IS A SECOND REQUEST ───────────────────────────────────────────
 *
 * Because the answer to "may I restart now?" is only knowable at the moment of
 * restarting. The download can take minutes; an ingest started during it would
 * be truncated by a relaunch authorised before it began. `hasActiveWrites()`
 * is therefore re-checked HERE, against the state that actually exists when the
 * swap happens — the same reasoning `pick-folder` records for re-checking after
 * its 60-second dialog, and the same reason the engine contract splits staging
 * from swapping at all.
 *
 * ── WHY IT DOES NOT RESPOND FIRST ──────────────────────────────────────────
 *
 * `POST /api/restart` can answer first because respawning a Node process cannot
 * really fail in a way the user needs told about. Replacing an application
 * bundle can: a read-only volume, a translocated copy, a revoked permission.
 * So the hook is AWAITED. On success it does not return — the process is gone
 * and the client's fetch rejects, which is precisely what the restart poller
 * already treats as normal. On rejection there IS a response, naming what went
 * wrong, and the old app is still running and still works.
 */
export async function updateApplyHandler(req, res, deps = null) {
  const caps = (deps && deps.caps) || getCapabilities();
  const busy = (deps && deps.hasActiveWrites) || hasActiveWrites;
  const hook = (deps && Object.hasOwn(deps, 'installUpdateHook'))
    ? deps.installUpdateHook
    : getDesktopHook(UPDATE_APPLY_HOOK);

  if (!usesInstallerUpdates(caps)) {
    // A git checkout finishes an update through POST /api/restart and always
    // has. Naming that route matters more than naming the capability: the
    // v3.31.0 defect was a refusal that told the user an internal identifier
    // and no way forward.
    const { status, body } = capabilityRefusal('updateStyle', 'install a downloaded update', {
      updateStyle: caps.updateStyle,
      hint: 'This install updates by pulling its own source. Use Check for updates, which finishes with a restart.',
    });
    return res.status(status).json(body);
  }
  if (busy()) {
    const { status, body } = conflictResponse('restart to finish the update');
    return res.status(status).json(body);
  }
  if (!updateJob || updateJob.state !== 'staged') {
    // 412 AND NOT 409, and the distinction is not pedantry. Every 409 in this
    // app means "somebody else is using this right now, try later" and carries
    // `conflictResponse`'s shape, which the frontend reads as exactly that. But
    // "there is nothing staged" is not a contended resource — waiting will
    // never make it true. A precondition of this request is simply not met, so
    // it says so with its own status and its own reason code, and cannot be
    // mistaken for a queue to wait in.
    return res.status(412).json({
      error: 'There is no downloaded update waiting to be installed.',
      reason: 'nothing-staged',
    });
  }
  if (typeof hook !== 'function') {
    const copy = updateFailureCopy('no-updater');
    return res.status(501).json({ ...copy, refused: 'updater_unavailable', releasesPageUrl: RELEASES_PAGE_URL });
  }

  const token = updateJob.token;
  updateJob.state = 'applying';
  updateJob.phase = 'installing';
  beginUpdate();
  try {
    // The token, straight back, unread and unmodified. This route does not
    // know what is in it and must not: a path here would be a
    // replace-any-directory primitive reachable from a page.
    // `stopConnections` (the Windows app): the person agreed, on the screen
    // that offered "Close the connection and update", to let the updater
    // stop an AI app's connection to this app (Claude Desktop keeps a copy of
    // the app running as the MCP bridge). Strictly `=== true`, and passed only
    // then, so every other request — and the Mac, which never offers it —
    // calls the hook with exactly the arguments it always had.
    const stopConnections = !!(req && req.body && req.body.stopConnections === true);
    const result = await hook({ token, onProgress: () => {}, ...(stopConnections ? { stopConnections: true } : {}) });
    // BOTH FAILURE SHAPES. The contract specifies a resolved `{ok:false,
    // reason, message}` for `prepareUpdate`; `installUpdate` is documented only
    // as "swap and relaunch", so it may reject instead. A resolved failure is
    // recognised here and its `message` — written for a user by the side that
    // knows what happened — is relayed. A REJECTION's `.message` is NOT mined,
    // because a rejection can also be an ordinary TypeError whose message
    // carries a path.
    if (result && result.ok === false) return applyFailed(res, result.reason, result.message, connectionFacts(result));
    // Reached only if the shell chose not to end the process. Harmless, and an
    // honest thing to be able to say, so it is said rather than assumed away.
    return res.json({ ok: true, relaunching: true, version: updateJob.version });
  } catch (err) {
    return applyFailed(res, reasonFromError(err), null);
  } finally {
    endUpdate();
  }
}

/**
 * One place that records a failed swap, so the resolved-failure arm and the
 * rejection arm cannot land the job in two different states.
 *
 * Back to `staged`, NOT `failed`: the verified bundle is still on disk and
 * still installable, so the honest state is "downloaded, not yet in place",
 * and the button that finishes it is still the right offer.
 */
function applyFailed(res, reason, message, extra = null) {
  const copy = updateFailureCopy(reason, message);
  updateJob.state = 'staged';
  updateJob.phase = 'staging';
  updateJob.reason = copy.reason;
  updateJob.error = copy.error;
  updateJob.hint = copy.hint;
  return res.status(500).json({ ...copy, ...(extra || {}), releasesPageUrl: RELEASES_PAGE_URL });
}

/**
 * Pure. What a failed install says about the AI app connections holding the
 * app (the Windows engine's `in-use-by-ai-app`): `{connections, canStopConnections}`
 * when, and only when, the engine offered to stop them; else null. ALLOW-LIST:
 * a count and a flag, never a PID, a path or anything else the engine carried.
 */
export function connectionFacts(result) {
  if (!result || typeof result !== 'object' || result.canStopConnections !== true) return null;
  const n = result.connections;
  if (!Number.isInteger(n) || n < 1 || n > 1000) return null;
  return { connections: n, canStopConnections: true };
}

// `guardConcurrent` on the REGISTRATION *and* a re-check inside the handler —
// the same two layers `pick-folder` carries, for the same reason. The
// middleware proves the state when the request arrived; the handler's own
// check is the one that matters, because it is the last thing that happens
// before an application bundle is swapped underneath a running ingest.
router.post('/update/apply', guardConcurrent('restart to finish the update'), (req, res) => updateApplyHandler(req, res));


/** POST /api/config/update — fetch latest code, hard-sync to origin/main, install deps, rebuild .app
 *
 * We use `fetch + reset --hard` instead of `pull` because `npm install` commonly
 * regenerates `package-lock.json` with machine-specific diffs, which make plain
 * `git pull` abort with "local changes would be overwritten". The app directory
 * is meant to track `main` verbatim — user data (domains/, .curator-config.json,
 * .sync-config.json) is all gitignored, so hard-reset is safe.
 *
 * FORKED on `canSelfUpdateViaGit` (see src/brain/install-mode.js). Every step
 * below — `git fetch`, `git reset --hard`, `npm install`, and re-running
 * `scripts/build-app.sh` (which ends in an ad-hoc `codesign --force --deep
 * --sign -`) — is impossible or actively destructive in a signed bundle. The
 * capability check is an EARLY RETURN above the pre-fork body, which is
 * otherwise unchanged: `git diff -w` on this hunk is pure insertion.
 *
 * The refusal is checked BEFORE the write-registry 409. In repo mode
 * `canSelfUpdateViaGit` is true, so control falls straight through to the same
 * `hasActiveWrites()` check as before and behaviour is unchanged; in bundle
 * mode "this build cannot do that at all" is the more useful answer than "not
 * right now".
 *
 * `deps` is the test-only seam: null in production. It is the ONLY reason an
 * offline suite can drive this handler — calling it for real runs
 * `git reset --hard origin/main` against the developer's own checkout.
 *
 * ── FORK ONE, ADDED FOR THE IN-APP UPDATER ─────────────────────────────────
 *
 * `updateStyle` is now checked FIRST, in the same shape and the same order as
 * `updateCheckHandler` above, and for the same reason: it has an answer for
 * every install form, while `canSelfUpdateViaGit` only says what one of them
 * cannot do. In repo mode `updateStyle` is 'git-pull', so control falls
 * straight through and every line below runs with the inputs it always had —
 * an EARLY RETURN above an otherwise unchanged body.
 *
 * That equivalence is proved BEHAVIOURALLY rather than by reading a diff:
 * `scripts/test-update-in-app.js` §2 extracts this function from
 * `git show HEAD:` and from the working tree and drives both through the same
 * `deps` seam over a repo-mode matrix, requiring the identical command
 * sequence and the identical response on every input.
 */
export async function updateHandler(_req, res, deps = null) {
  const caps = (deps && deps.caps) || getCapabilities();
  // FORK ONE — `updateStyle`. See the docblock above.
  if (usesInstallerUpdates(caps)) return installerUpdateApply(res, deps);
  // FORK TWO — unchanged.
  if (!caps.canSelfUpdateViaGit) {
    const { status, body } = capabilityRefusal('canSelfUpdateViaGit', 'update the app', {
      hint: 'Packaged builds are replaced by the installer, not by pulling this checkout.',
    });
    return res.status(status).json(body);
  }
  const execAsync = (deps && deps.execAsync) || defaultExec;
  // v3.0.1-beta.8: refuse to update while any wiki write is in flight.
  // The update flow does `git reset --hard origin/main` (safe — only touches
  // tracked app files, domains/ is gitignored) followed by `/api/restart`
  // (NOT safe — kills the Node process, can truncate in-flight wiki writes).
  // The atomic-write fix in this same release makes the truncation
  // recoverable, but the kindest UX is still to refuse the update rather
  // than abort a running ingest.
  if (hasActiveWrites()) {
    const { status, body } = conflictResponse('update the app');
    return res.status(status).json(body);
  }

  // Shared exec options — the env override is what makes `npm` resolvable under
  // the .app wrapper's minimal PATH.
  const execOpts = (extra = {}) => ({ cwd: PROJECT_ROOT, env: SUBPROCESS_ENV, ...extra });
  let beforeSha = null, afterSha = null;

  // The ref this install tracks. On `stable` the branch is `main`, so the two
  // commands built from it below are the byte-identical strings this handler
  // has always run — proved differentially against the pre-change handler on
  // the same seam, and pinned as literals by scripts/test-release-channel.js.
  //
  // DO NOT extend this to a second channel by swapping the name into these two
  // commands: `git reset --hard origin/<b>` cannot resolve on a standard
  // install, which is a single-branch shallow clone. The measurement and the
  // command shape that does work are recorded in src/brain/config.js.
  const { branch } = (deps && deps.releaseRef) || getReleaseRef();

  // Flag this domain-global operation so an ingest that arrives during the
  // git-reset / npm-install window is refused with a clear 409 (see the
  // matching check in src/routes/ingest.js). Cleared in `finally`.
  beginUpdate();
  try {
    // 0. PREFLIGHT: is git reachable at all? The six commands below all assume
    //    it. Without this, a machine with no git (Xcode CLT never installed, or
    //    removed) fails at step 1 with the shell's own text —
    //    "/bin/sh: git: command not found" — which names no remedy. The same
    //    class is worse in Personal Sync, where `friendlyError`'s
    //    `msg.includes('not found')` catch-all renders it as "Repository not
    //    found. Check the URL — it must be a private repo you own." (a
    //    confidently wrong diagnosis; fixed at source in src/brain/sync.js).
    //
    //    This ADDS one command to the sequence and changes none of the six.
    //    ~5 ms against a flow that already takes minutes.
    try {
      await execAsync('git --version', execOpts({ timeout: 5000 }));
    } catch {
      throw new Error(GIT_MISSING_MESSAGE);
    }

    // 1. Fetch before resetting so we never hard-reset to a stale ref if the remote is unreachable.
    await execAsync('git fetch origin ' + branch, execOpts({ timeout: 30000 }));

    // 2. Record before/after SHAs so the response explains what changed.
    const before = await execAsync('git rev-parse HEAD', execOpts({ timeout: 5000 }));
    beforeSha = before.stdout.trim().slice(0, 7);

    // 3. Hard-sync to origin/main. Discards any local modifications to tracked files
    //    (including the common `package-lock.json` regeneration) without touching gitignored data.
    await execAsync('git reset --hard origin/' + branch, execOpts({ timeout: 10000 }));
    const after = await execAsync('git rev-parse HEAD', execOpts({ timeout: 5000 }));
    afterSha = after.stdout.trim().slice(0, 7);

    // 4. Install deps. Uses the absolute node binary's directory so `npm` resolves
    //    under the .app wrapper's minimal PATH.
    try {
      await execAsync('npm install --silent --no-audit --no-fund', execOpts({ timeout: 120000 }));
    } catch (npmErr) {
      // "npm: command not found" is the classic sign of a pre-v2.3.5 running app:
      // the files on disk already contain the PATH fix, but the currently-running
      // process (which is what spawned this subprocess) doesn't. Restarting picks
      // up the fixed version. Since v2.3.4→v2.3.5 added no dependencies, the
      // existing node_modules is still correct and a restart is sufficient.
      const msg = (npmErr.message || '').toLowerCase();
      // The third form is cmd.exe's wording on Windows (v3.87.0).
      const pathIssue = msg.includes('npm: command not found') || msg.includes('npm: not found') ||
        msg.includes("'npm' is not recognized as an internal or external command");
      if (pathIssue) {
        return res.json({
          ok: true,
          restarting: true,
          partial: true,
          from: beforeSha,
          to:   afterSha,
          warning: `Files updated ${beforeSha} → ${afterSha}. ` +
                   `npm couldn't be found under the running app's PATH — a known issue in ` +
                   `older versions that's fixed in the update you just pulled. Restarting will ` +
                   `load the fixed updater. No dependency install is needed for this version bump.`,
        });
      }

      // v3.0.1-beta.10: classify other common npm install failures so the
      // user sees an actionable next step rather than the cryptic
      // "Command failed: npm install --silent --no-audit --no-fund".
      //
      // Reported case that motivated this: a user's `~/.npm/_cacache` had a
      // partial file from a prior force-quit, so every npm install failed
      // with `EACCES: permission denied, rename ...`. The previous error
      // message gave them no hint that `npm cache clean --force` would fix
      // it. The classifier maps each well-known npm-failure pattern to a
      // plain-English remediation that the frontend renders verbatim in
      // the Settings → Updates banner.
      //
      // For genuinely unknown errors we still re-throw the raw npmErr so
      // the user sees the actual text and can google it — never hide an
      // error we don't recognise.
      const classification = classifyNpmError(npmErr.message, beforeSha, afterSha);
      if (classification.actionable) {
        const enriched = new Error(classification.actionable);
        enriched.original = npmErr.message;
        enriched.classification = classification.kind;
        throw enriched;
      }
      throw npmErr;
    }

    // 5. Rebuild the .app so the AppleScript stays current with the code (non-fatal).
    //    Not on Windows (v3.87.0): there is no .app and no bash there; the
    //    one-line install's Start / Stop scripts live in the checkout and are
    //    refreshed by the reset above.
    const platform = (deps && deps.platform) || process.platform;
    if (platform !== 'win32') {
      await execAsync('bash scripts/build-app.sh', execOpts({ timeout: 30000 })).catch(() => {});
    }

    res.json({
      ok: true,
      restarting: true,
      from: beforeSha,
      to:   afterSha,
    });
  } catch (err) {
    res.status(500).json({
      error: err.message,
      from: beforeSha,
      to:   afterSha,
    });
  } finally {
    // v3.0.1-beta.8: ALWAYS clear the update flag — success path leads to a
    // restart anyway, but failure path must release so future ingests aren't
    // blocked. Runs even after the early `return` for the partial-success
    // npm-PATH case.
    endUpdate();
  }
}

router.post('/update', (req, res) => updateHandler(req, res));

// ── Damaged settings files (v4.1.2, the F2 follow-up) ───────────────────────
//
// src/brain/config.js holds THE RULE: a .curator-config.json or
// .sharedbrain-config.json that is present but unreadable, not JSON or the
// wrong shape is never overwritten; a copy is kept beside it as
// `<file>.unreadable-<sha:12>` and every write is refused (`config_unreadable`,
// 409 — src/brain/user-errors.js maps a route's 500 to it). These two routes
// are the app shell's banner: one READ that names each damaged file and its
// kept copy, and the explicit "Start fresh" that sets one aside.
//
//   GET  /api/config/settings-files
//        → {ok:true, files:[{file, state:'missing'|'ok'|'damaged', reason?, backup?}]}
//   POST /api/config/settings-files/set-aside   body exactly {file}
//        → 200 {ok:true, file, backup} | 409 {ok:false, reason} | 400
//
// Basenames only, never a path. The set-aside verifies its byte-for-byte copy
// before removing the live file (setAsideSettingsFile), and refuses a file that
// is not damaged — so a stale banner can never remove a good settings file.
const SETTINGS_FILES = Object.freeze({
  '.curator-config.json': { status: getConfigFileStatus, setAside: setAsideDamagedConfig },
  '.sharedbrain-config.json': { status: getSharedBrainConfigFileStatus, setAside: setAsideDamagedSharedBrainConfig },
});
const SET_ASIDE_REFUSALS = {
  not_damaged: 'That settings file can be read, so it was not set aside.',
  missing: 'That settings file is not there, so there is nothing to set aside.',
  unreadable_bytes: 'This computer did not let The Curator read that settings file, so no copy could be kept and it was not set aside. Check the file’s permissions in The Curator’s data folder, then try again.',
  copy_failed: 'The Curator could not keep a copy of that settings file, so it was not set aside. Check that the disk is not full, then try again.',
};

export function settingsFilesStatus() {
  return Object.values(SETTINGS_FILES).map((f) => {
    try { return f.status(); } catch { return null; }
  }).filter(Boolean);
}

router.get('/settings-files', (_req, res) => {
  res.json({ ok: true, files: settingsFilesStatus() });
});

router.post('/settings-files/set-aside', guardConcurrent('set a settings file aside'), (req, res) => {
  const b = req.body;
  const file = b && typeof b === 'object' && !Array.isArray(b) && Object.keys(b).length === 1 ? b.file : undefined;
  if (typeof file !== 'string' || !Object.prototype.hasOwnProperty.call(SETTINGS_FILES, file)) {
    return res.status(400).json({ ok: false, reason: 'unknown_file',
      error: `The request body must be {file}, one of ${Object.keys(SETTINGS_FILES).join(', ')}.` });
  }
  let r;
  try { r = SETTINGS_FILES[file].setAside(); }
  catch (err) { return res.status(500).json({ ok: false, error: scrubPaths(err?.message || 'The file could not be set aside.') }); }
  if (!r || !r.setAside) {
    const reason = (r && r.reason) || 'copy_failed';
    return res.status(409).json({ ok: false, reason, error: SET_ASIDE_REFUSALS[reason] || SET_ASIDE_REFUSALS.copy_failed });
  }
  res.json({ ok: true, file, backup: r.backup });
});

export default router;
