import './brain/drop-shell-keys.js';   // before dotenv: an AI key inherited from the shell is not one the person gave the app
import 'dotenv/config';
import express from 'express';
import { serverLine } from './brain/shell-keys.js';
import path from 'path';
import { readFileSync, chmodSync, existsSync, openSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { execFile, spawn } from 'child_process';
import { planBrowserOpen, closeCwdExeLookup } from './brain/subprocess-env.js';
import { startHealthUndo } from './brain/health-undo.js';
import domainsRouter from './routes/domains.js';
import ingestRouter from './routes/ingest.js';
import queryRouter from './routes/query.js';
import wikiRouter from './routes/wiki.js';
import chatRouter, { isChatPlanRequest } from './routes/chat.js';
import syncRouter from './routes/sync.js';
import configRouter, { maybeAutoSyncOpenRouter } from './routes/config.js';
import healthRouter from './routes/health.js';
import modelsRouter from './routes/models.js';
import { startHealthBackground, noteMutatingRequestStart, noteMutatingRequestEnd } from './brain/health-background.js';
import { noteWrite } from './brain/git-limit.js';
import { startConfigBackupPrune } from './brain/config-backup-prune.js';
import { enableStatusCache as enableSyncStatusCache } from './brain/sync.js';
import rawNamesRouter from './routes/raw-names.js';
import publishedDatesRouter from './routes/published-dates.js';
import sourceTextsRouter from './routes/source-texts.js';
import computersRouter, { presenceRouter } from './routes/computers.js';
import needsRouter from './routes/needs.js';
import teamRouter, { settleAfterCheck } from './routes/team.js';
import glanceRouter from './routes/glance.js';
import workRouter from './routes/work.js';
import allProjectsRouter from './routes/all-projects.js';
import continueRouter from './routes/continue.js';
import startRouter from './routes/start.js';
import agentProofRouter from './routes/agent-proof.js';
import mcpRouter    from './routes/mcp.js';
import mcpInstallRouter from './routes/mcp-install.js';
import compileRouter from './routes/compile.js';
import sharedbrainRouter from './routes/sharedbrain.js';
import diagnosticsRouter from './routes/diagnostics.js';
import ingestQueueRouter from './routes/ingest-queue.js';
import memoryRouter from './routes/memory.js';
import writeStatusRouter from './routes/write-status.js';
import setupRouter from './routes/setup.js';
import setupOverviewRouter from './routes/setup-overview.js';
import setupConnectRouter from './routes/setup-connect.js';
import githubAccessRouter from './routes/github-access.js';
import setupInstructionsAllRouter, { isReadOnlyPlanRequest } from './routes/setup-instructions-all.js';
import { isTicketRequest } from './routes/press-gate.js';
import kitPageRouter from './routes/kit-page.js';
import constellationRouter from './routes/constellation.js';
import { startConstellationJobs } from './brain/constellation-jobs.js';
import { pruneSetupBackups } from './brain/setup-install/index.js';
import { getProviderInfo, migrateRetiredModelSelections } from './brain/llm.js';
import { hasActiveWrites, conflictResponse } from './brain/write-registry.js';
import { APP_ROOT, getCredentialFiles, getLogsDir } from './brain/paths.js';
import { ensureDefaultDomainsDir, getDomainsDir } from './brain/config.js';
import { registerInstance, listOtherInstances, describeOthers } from './brain/instance-probe.js';
import { describeInstall } from './brain/install-mode.js';
import { planRestart } from './brain/restart.js';
import { recoverOnBoot as recoverIngestQueueOnBoot } from './brain/ingest-queue.js';
import { logInfo, logWarn, logError, getLogFilePath } from './brain/logger.js';
import { ensureMcpLauncherShim } from './brain/mcp-launcher.js';
import { recordDomainIdentities } from './brain/domain-identity.js';
import { userErrorBodies, apiNotFound, apiErrorHandler } from './brain/user-errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Audit I F-1 (v4.17.0): on Windows, never let a bare program name (git, npm,
// explorer) be found in a spawn's cwd — a project folder could hold git.exe.
closeCwdExeLookup();
if (serverLine()) console.error(serverLine());
// APP_ROOT is the CODE root (read-only in a packaged .app). Used for the
// restart spawn and as its cwd. User-data paths come from paths.js instead.
const PROJECT_ROOT = APP_ROOT;

// Read version once at startup
const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url))
);

// ── Credential-file permission hardening (v3.0.1-beta.20) ─────────────────────
// New writes already land at 0600 via writeFileAtomic({mode}). This one-shot
// startup sweep catches files created by an OLDER version (which wrote 0644),
// so existing installs are hardened immediately rather than on the next write.
// Best-effort + per-file try/catch: a file owned by another user, or absent,
// must never block startup. .knowledge-git/config is included because git
// embeds the sync PAT in the remote URL there.
// v3.1.0+: the list comes from paths.js (shared with diagnostics.js), so the
// sweep automatically follows these files if the user-data dir moves out of the
// app root — as it does in a packaged .app.
for (const { abs } of getCredentialFiles()) {
  try {
    if (existsSync(abs)) chmodSync(abs, 0o600);
  } catch { /* best-effort */ }
}

// ── Default domains folder provisioning (v3.30.x) ─────────────────────────────
// A repo checkout ships `domains/` (a TRACKED .gitkeep), so this is a no-op
// there — `existsSync` is true and nothing is written. A packaged .app resolves
// the default under ~/Library/Application Support/The Curator, where on a fresh
// install NOTHING had ever created it: `sync.setup()` died on its first
// statement writing `<domains>/.gitignore`, and `listDomains()` threw ENOENT
// which the Domains view rendered as "Could not load domains" on a brand-new
// install. See ensureDefaultDomainsDir's docblock for why a CONFIGURED
// domainsPath is deliberately never created, and files.js's listDomains for
// why the read layer tolerates absence independently of this.
// Best-effort: a failure is announced on stderr and in the log, and startup
// continues — the app must still come up to explain itself.
const domainsProvision = ensureDefaultDomainsDir();
if (domainsProvision.status === 'created') {
  console.error(`[The Curator] Created knowledge folder ${domainsProvision.dir}`);
  logInfo('server', `Created knowledge folder ${domainsProvision.dir}`);
} else if (domainsProvision.status === 'failed') {
  const msg = `Could not create the knowledge folder ${domainsProvision.dir}: ` +
              `${domainsProvision.error && domainsProvision.error.message}`;
  console.error(`[The Curator] ${msg}`);
  logError('server', msg);
} else if (domainsProvision.status === 'refused') {
  // The Windows app only (config.js windowsDomainsDir): the knowledge folder
  // set is unsafe, so nothing reads or writes it; the app still starts, so
  // the Domains page can say so and offer another folder.
  const msg = domainsProvision.error && domainsProvision.error.message;
  console.error(`[The Curator] ${msg}`);
  logError('server', msg);
}

// ── Batch-ingest queue boot recovery (Track 3) ─────────────────────────────────
// Any job left `running` on disk was interrupted by a crash or this very
// restart. Reset it to `paused`/`interrupted` for the user to review — this
// NEVER auto-resumes a worker (spending the user's API budget on its own on
// launch is unacceptable); it only makes the on-disk state consistent so the
// UI can offer a Resume button. Best-effort: must never block or fail startup.
recoverIngestQueueOnBoot()
  .then(({ recovered }) => {
    if (recovered > 0) {
      const msg = `Recovered ${recovered} interrupted batch job(s) on boot — paused for review.`;
      console.error(`[ingest-queue] ${msg}`);
      logWarn('ingest-queue', msg);
    }
  })
  .catch(err => {
    const msg = `Boot recovery failed (non-fatal): ${err && err.message}`;
    console.error(`[ingest-queue] ${msg}`);
    logError('ingest-queue', msg);
  });

const app = express();
const PORT = process.env.PORT || 3333;

// v4.24.0: The Curator is a page of its own and is never shown inside another
// one. On EVERY reply (page, file, refusal, /api), so it stands before the
// static files and every guard. Two spellings of one rule: `frame-ancestors`
// is what today's browsers read, X-Frame-Options what older ones know. The
// policy names nothing else on purpose: this is not a content policy.
// "Continue…" needs it too: a page that lays an invisible frame over its own
// button would borrow the person's press, and that press carries our Origin.
app.use((_req, res, next) => {
  res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

// No /api reply is ever kept by a browser: they carry the person's own text
// (wiki pages, projects, chats), and a browser's disk cache is outside the
// knowledge folder. Mounted before everything, so a refusal, an unreadable
// request and a 404 carry it too; a route may only repeat it (the event
// streams do). `no-cache` is NOT enough: it stores the reply and only asks
// again before using it. The map's routes keep their ETag: the page sends
// If-None-Match itself. Static files are not touched — `max-age=0` with an
// ETag is what refreshes a browser tab after an update.
app.use('/api', (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

// Raised from the 100kb default so a large Health batch plan (the broken-link /
// orphan apply endpoints POST the full plan as JSON — 1000+ entries on a mature
// domain) doesn't get rejected with HTTP 413. This is a localhost app, so a
// generous limit carries no DoS risk.
app.use(express.json({ limit: '50mb' }));

// ── Static assets — deliberately WITHOUT directory indexes (cutover) ─────────
// `index: false` is load-bearing, not tidiness. express.static defaults to
// `index: 'index.html'`, which means a request for "/" was answered by THIS
// MOUNT, from src/public/index.html, and never reached the app.get('*')
// catch-all below. Measured before the v3.9.0 cutover: `GET /` returned the
// shipping app's <title>The Curator</title> AND returned 200 even with
// `Host: evil.com`, because this mount is registered ABOVE the Host-header
// guard.
//
// v3.41.0 deleted src/public/index.html along with the rest of the
// pre-redesign shell, so there is no longer a file here for the index option
// to find — but the option STAYS FALSE, because the property being protected
// is "the route table is the single place that decides which HTML shell a
// path gets", not "the old file is absent". Dropping a new index.html into
// src/public/ must not be able to silently take "/" back from the catch-all.
//
// Two consequences, both deliberate:
//   - "/" resolves through the catch-all, which sits BELOW the Host and
//     Origin guards, so it is covered by them. Strictly a tightening; every
//     real browser sends a loopback Host.
//   - Directory REDIRECTS are a separate option and stay on, so a bare "/next"
//     still 301s to "/next/" exactly as before; the explicit route below then
//     answers it (previously this mount's index option did).
// Asset requests (/next/app.js, /next/tokens/color.css, ...) are unaffected:
// they name a file, so the index option never applied to them.
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

// ── Cross-origin guard (v3.0.1-beta.20) ───────────────────────────────────────
// The Curator binds to 127.0.0.1 (see startListen below), so it's not reachable
// from the LAN. The remaining browser-side risk is a malicious web page the user
// has open issuing state-changing fetch() calls to http://localhost:3333, or a
// DNS-rebinding attack pointing an attacker hostname at the loopback address.
// Both surface a cross-origin `Origin` header. We reject any MUTATING request
// whose Origin is present and not one of our own loopback origins. Requests with
// NO Origin header (curl, scripts, the documented revoke flow, server-to-server)
// are allowed — they aren't browser-driven and so aren't the CSRF vector. GETs
// are never blocked (static assets + SPA navigation).
const ALLOWED_ORIGINS = new Set([
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
]);

// ── Host-header guard (v3.0.2) ────────────────────────────────────────
// The Origin guard below only covers MUTATING requests — a DNS-rebinding page
// (attacker.com re-pointed at 127.0.0.1) makes what the browser considers
// same-origin GETs, with no Origin header and a fully readable response. That
// exposed every GET endpoint (wiki content, config, connection metadata).
// Rebinding cannot forge the Host header, so validating it closes the hole
// app-wide. Requests with no Host (bare HTTP/1.0 clients) are allowed — they
// are not browsers. The server only binds 127.0.0.1, so no legitimate client
// ever reaches us under a non-loopback hostname.
const ALLOWED_HOSTS = new Set([
  `localhost:${PORT}`,
  `127.0.0.1:${PORT}`,
  `[::1]:${PORT}`,
  'localhost',
  '127.0.0.1',
  '[::1]',
]);
app.use((req, res, next) => {
  const host = req.headers.host;
  if (host && !ALLOWED_HOSTS.has(host.toLowerCase())) {
    return res.status(403).json({
      error: 'Invalid Host header. The Curator only serves requests addressed ' +
             `to http://localhost:${PORT} or http://127.0.0.1:${PORT}.`,
    });
  }
  next();
});
const MUTATING_METHODS = new Set(['POST', 'PUT', 'DELETE', 'PATCH']);
app.use((req, res, next) => {
  if (!MUTATING_METHODS.has(req.method)) return next();
  const origin = req.get('origin');
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return res.status(403).json({
      error: 'Cross-origin request blocked. The Curator only accepts requests ' +
             `from its own interface (http://localhost:${PORT}).`,
    });
  }
  // The second lock (v4.26.0): a browser that says "this comes from another site" is believed also when it sent no Origin.
  // Absent, as from curl and scripts: as before. A page at 127.0.0.1 that asks localhost is another site too; the app's own
  // page and the desktop window only use addresses without a host.
  const site = req.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') {
    return res.status(403).json({
      error: 'Cross-origin request blocked. The Curator only accepts requests ' +
             `from its own interface (http://localhost:${PORT}).`,
    });
  }
  next();
});

// Plain-language errors at the exit (src/brain/user-errors.js): rewrites ONLY a
// body whose `error` is raw machine text; every deliberate message passes
// through byte-identical. After the Host/Origin guards, before every router.
app.use('/api', userErrorBodies);
// v4.12.0 (C-7): the background Health scan waits for a lull — a tiny counter
// of mutating /api requests (in flight, and when the last one ended).
app.use('/api', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  if (isChatPlanRequest(req.method, req.path)) return next(); // CN-24.5: the free, read-only plan of a selection ask (exact route)
  noteMutatingRequestStart();
  // v4.17.1 (E1): a kept status reading never outlives a write the app makes.
  // (R2) Except Setup's instruction PREVIEW, a POST that writes nothing and runs
  // at every page load: it dropped every kept reading twice per load. Nor the request for a press ticket, one per drawn button.
  const writes = !isReadOnlyPlanRequest(req.method, req.path) && !isTicketRequest(req.method, req.path);
  if (writes) noteWrite();
  let done = false;
  const end = () => { if (!done) { done = true; noteMutatingRequestEnd(); if (writes) noteWrite(); } };
  res.on('finish', end);
  res.on('close', end);
  next();
});
app.use('/api/domains', domainsRouter);
app.use('/api/ingest', ingestRouter);
app.use('/api/query', queryRouter);
app.use('/api/wiki', wikiRouter);
app.use('/api/chat', chatRouter);
app.use('/api/sync', syncRouter);
app.use('/api/config',  configRouter);
app.use('/api/health',  healthRouter);
app.use('/api/models', modelsRouter);
app.use('/api/constellation', constellationRouter);
app.use('/api/raw-names', rawNamesRouter);
app.use('/api/published-dates', publishedDatesRouter);
app.use('/api/source-texts', sourceTextsRouter);
app.use('/api/computers', computersRouter);
app.use('/api/presence', presenceRouter);
app.use('/api/needs', needsRouter);
// v4.19.0: Team projects (the presses of a person; the one door to team-record.js)
// and the widget's one reading.
app.use('/api/team', teamRouter);
app.use('/api/glance', glanceRouter);
app.use('/api/work', workRouter);
app.use('/api/all-projects', allProjectsRouter);
// v4.24.0: "Continue…". Its one POST opens another program, so it asks for the app's own Origin AND a ticket only the app's page can read.
app.use('/api/continue', continueRouter);
// v4.26.0: the list an agent sent, the person's press on it, Finish and Undo. The one door to start-run.js and start-undo.js.
app.use('/api/start', startRouter);
// v4.24.0: did the agent that was just connected read the brain? Read from the usage log; writes nothing.
app.use('/api/agent-proof', agentProofRouter);
// Get updates can bring what a Team project needs: when one ends, the app's one
// travel tick looks at once instead of at its next turn.
app.use('/api/sharedbrain', (req, res, next) => {
  if (req.method === 'POST' && /^\/[^/]+\/pull$/.test(req.path)) res.on('finish', () => { import('./brain/lane.js').then((m) => m.wakeTravel()).catch(() => {}); });
  next();
});
// v3.85.0 — "My Curator in your tools": writes OTHER tools' MCP configs, so its
// POSTs carry their own stricter gate (Origin REQUIRED) — see the router.
app.use('/api/mcp/install', mcpInstallRouter);
app.use('/api/mcp',     mcpRouter);
app.use('/api/compile', compileRouter);
app.use('/api/sharedbrain', sharedbrainRouter);
app.use('/api/diagnostics', diagnosticsRouter);
app.use('/api/ingest-queue', ingestQueueRouter);
app.use('/api/memory', memoryRouter);
// Read from the disk at the first request, not at the start: who never opens Settings › Trash or fits a reading plan, or does not
// use Claude & ChatGPT, never holds these files in memory (scripts/test-light-start.js). A file that cannot be loaded is said to the page and in the log.
const later = (load) => {
  let router = null;
  return async (req, res, next) => {
    try { router ??= (await load()).default; } catch (err) {
      console.error(`[${req.baseUrl}] this part of the app could not be loaded:`, err);
      const words = 'This part of The Curator could not be loaded.', fix = 'Quit The Curator and open it again.';
      return res.status(500).json({ ok: false, code: 'failed', why: 'failed', error: `${words} ${fix}`, words, fix });
    }
    return router(req, res, next);
  };
};
const readingPlanRouter = later(() => import('./routes/reading-plan.js'));
const trashRouter = later(() => import('./routes/trash.js'));
const cloudRouter = later(() => import('./routes/cloud.js'));
const cloudSavesRouter = later(() => import('./routes/cloud-saves.js'));
app.use('/api/reading-plan', readingPlanRouter);
// Settings › Trash (v3.76.0): list / restore / delete-forever one entry.
app.use('/api/trash', trashRouter);
// v4.17.0: GET /overview lives in its own router, mounted BEFORE the installer's
// (same URL; the order is the contract).
app.use('/api/setup/connect', setupOverviewRouter);
app.use('/api/setup/connect', setupConnectRouter);
app.use('/api/setup/instructions-all', setupInstructionsAllRouter);
app.use('/api/setup', setupRouter);
// v4.20.0 (F66): every GitHub token of this computer. Each request that acts needs the app's own Origin.
app.use('/api/github-access', githubAccessRouter);
// v4.21.0: Phone & web, this person's own Cloudflare server. Each request that acts needs the app's own Origin.
app.use('/api/cloud', cloudRouter);
app.use('/api/cloud-saves', cloudSavesRouter);
// READ route. Deliberately not registered as a write and not behind
// guardConcurrent — see the docblock in src/routes/write-status.js.
app.use('/api/write-status', writeStatusRouter);

// Version endpoint — used by the UI to display the current app version.
// Also reports on-disk version (from package.json) so the UI can detect
// "files updated but process not restarted" and prompt the user.
app.get('/api/version', (req, res) => {
  let onDiskVersion = version;
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
    onDiskVersion = pkg.version;
  } catch { /* fall back to startup version */ }
  const restartRequired = onDiskVersion !== version;
  // installMode / capabilities ride along so the install form is OBSERVABLE
  // rather than inferred. Purely ADDITIVE: every existing consumer reads
  // `version`, `onDiskVersion` and `restartRequired`, and those are unchanged.
  res.json({ version, onDiskVersion, restartRequired, ...describeInstall() });
});

// ── Restart endpoint — used after updates ────────────────────────────────────
//
// Replaces this server process with a fresh one. Pre-v2.7.1 used
// exec("nohup ... &") + closure-callback chaining, which had a race:
// if server.close() callback hadn't fired by the safety-timeout (3s),
// the spawn could run while the old process still held port 3333,
// and the brand-new child would crash on EADDRINUSE — leaving zero
// servers running. Users would see a stuck "v2.x.y · restart" badge
// after every update.
//
// v2.7.1 fix: use Node-native `spawn` with `detached: true` + `unref()`
// for a properly-detached child that's independent of this process's
// stdio and lifecycle. Paired with EADDRINUSE retry on the listen call
// at startup (see startListenWithRetry below) so the child waits if
// the parent hasn't released the port yet.
/**
 * v3.87.0, Windows only: the restarted server's stdio. start-curator.ps1
 * sends the first server's output to %LOCALAPPDATA%\TheCurator\logs\server.log,
 * which is getLogsDir() on win32 (src/brain/paths.js — same %LOCALAPPDATA%
 * base, same TheCurator\logs). Opened for APPEND; the parent exits moments
 * later, so its copy of the descriptor closes with it. Any failure falls back
 * to 'ignore' — a restart must never fail because a log could not be opened.
 * Module scope, called only on win32, so test-install-mode.js §5c (which
 * compiles the route with a fixed set of names and no platform) never reaches it.
 */
function windowsRestartStdio() {
  try {
    const dir = getLogsDir();
    mkdirSync(dir, { recursive: true });
    const fd = openSync(path.join(dir, 'server.log'), 'a');
    return ['ignore', fd, fd];
  } catch {
    return 'ignore';
  }
}

app.post('/api/restart', (_req, res) => {
  // v3.0.1-beta.8: refuse to restart while any wiki write is in flight.
  // The spawn-and-exit dance kills the current process; an in-flight ingest
  // would lose its remaining writes. The atomic-write fix in this release
  // makes the partial state recoverable (no zero-byte files), but the
  // best UX is still to wait. Update flow (POST /api/update) has the same
  // guard so its restart trigger doesn't bypass this.
  if (hasActiveWrites()) {
    const { status, body } = conflictResponse('restart the app');
    return res.status(status).json(body);
  }
  // FORKED on `restartStyle` (see src/brain/restart.js for the whole argument).
  // The write-registry refusal above is checked FIRST and is unchanged, so a
  // restart during an ingest is still refused identically in both modes; the
  // capability only decides HOW a permitted restart is performed.
  const plan = planRestart();
  if (!plan.ok) {
    logWarn('server', 'Restart requested but this build cannot restart itself.');
    return res.status(plan.status).json(plan.body);
  }
  logInfo('server', plan.style === 'app-relaunch'
    ? 'Restart requested — relaunching the desktop app.'
    : 'Restart requested — spawning a replacement process.');
  res.json(plan.body);

  // Brief delay so the HTTP response can flush before we tear down.
  setTimeout(() => {
    if (plan.style === 'app-relaunch') {
      // The shell's own relaunch. It is not expected to return; if it throws,
      // the response has already been sent, so the only useful thing left is
      // to say so in the log rather than fall through to the spawn — which is
      // the second-window bug this branch exists to remove.
      try {
        plan.perform();
      } catch (err) {
        logError('server', `The desktop relaunch failed: ${err && err.message}`);
      }
      return;
    }
    // Spawn the replacement BEFORE we close this server. Detached + unref
    // makes the child fully independent — survives our process.exit.
    // The child inherits PATH and env vars (so npm and friends resolve
    // correctly under the .app wrapper).
    // v3.87.0: on Windows a detached child gets a console window of its own;
    // windowsHide keeps it hidden (the one-line install starts the server with
    // no window, and a restart must not grow one). Off Windows the options are
    // exactly what they were. The env — the private runtime's PATH included —
    // is inherited either way.
    const child = spawn(
      process.execPath,
      [path.join(PROJECT_ROOT, 'src/server.js')],
      {
        cwd: PROJECT_ROOT,
        detached: true,
        // win32: stdout/stderr append to the same server.log start-curator.ps1
        // redirects the first server into, so its failure explanation keeps
        // reading the RUNNING server's output after a restart. Elsewhere,
        // and if that log cannot be opened: 'ignore', as always.
        stdio: process.platform === 'win32' ? windowsRestartStdio() : 'ignore',
        env: { ...process.env, CURATOR_NO_OPEN: '1' },
        ...(process.platform === 'win32' ? { windowsHide: true } : {}),
      }
    );
    child.unref();

    // Force-close all open connections (idle keep-alives included) so the
    // port is released for the new child as fast as possible.
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    server.close();

    // Exit after a brief grace period. The child has EADDRINUSE retry on its
    // listen call, so even if we haven't fully released the port by the time
    // it tries to bind, it'll wait and retry rather than crashing.
    setTimeout(() => process.exit(0), 500);
  }, 200);
});

// ═══ THE CUTOVER (v3.9.0) — COMPLETED (v3.41.0) ══════════════════════════════
// "/" and the SPA catch-all serve the REDESIGNED shell
// (src/public/next/index.html). v3.9.0 kept the pre-redesign frontend alive at
// "/old" "for 2-3 releases"; thirty releases later src/public/{app,markdown}.js,
// index.html and styles.css are DELETED — 614 KB that every install downloaded
// and no route served.
//
// All of next/index.html's refs are ROOT-ABSOLUTE and /next/-prefixed
// (test-next-asset-paths.js pins this; v3.6.1 made them so precisely for the
// cutover), so it loads the same /next/app.js no matter which path served the
// HTML: "/", "/next/" and a deep SPA path are interchangeable.
//
// "/old" REDIRECTS to "/" rather than 404ing, and the choice is deliberate:
//   • Without an explicit route, "/old" would fall through to the catch-all
//     and be answered by the /next shell at 200 — the app WOULD work, but the
//     URL bar would keep reading "/old" forever, so a bookmark from the
//     pre-cutover era never self-corrects and every future reader has to
//     re-derive why that path renders the new app.
//   • A 404 breaks a bookmark that a working app is sitting behind. There is
//     nothing to recover at "/old" and nothing lost by landing the user at
//     "/" — it is the same application, reading the same files on disk.
//   • 302, NOT 301. A permanently-cached redirect on a path we intend to
//     delete outright has no recovery story; a temporary one can simply stop
//     being registered.
//
// The trailing-slash form is handled by this ONE handler's own path list, not
// by a second `app.get('/old/')` route. Express's router is non-strict by
// default, so a '/old/' route ALSO matches '/old'; when v3.9.0 tried that, the
// separate route caught both and redirected '/old' to itself — reproduced live
// as an endless 302 loop. Both forms now name the same destination ("/"), which
// is a different path from either of them, so no self-redirect is expressible
// here at all.
app.get(['/old', '/old/'], (req, res) => {
  res.redirect(302, '/');
});

// /next keeps working — bookmarks, muscle memory, and every link written
// during the redesign. It serves the SAME shell as "/" (one file, not a copy).
// A bare "/next" is still 301'd to "/next/" by the static mount's directory
// redirect (that option is unrelated to `index: false`); this route then
// answers "/next/". The bare form is kept in the list as a direct fallback in
// case that redirect behaviour ever changes.
app.get(['/next', '/next/'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'next', 'index.html'));
});

// The DEV-ONLY kit page (kit v1): /next/kit.html + /next/kit.js, served from
// src/dev/kit/ only with CURATOR_KIT_PAGE=1; a 404 otherwise, in every
// install. See src/routes/kit-page.js.
app.use(kitPageRouter);

// An unknown /api path (any method) is a JSON 404, never the SPA's HTML at
// 200; then the /api error handler (malformed or oversized JSON, a thrown
// route) answers JSON. app.use, not a '/api/' + '*' route: this file is
// comment-stripped by suites whose stripper does not see inside strings.
app.use('/api', apiNotFound);
app.use('/api', apiErrorHandler);

// Catch-all: serve the SPA shell. Post-cutover this is the NEXT shell — and
// because the static mount above now runs with `index: false`, "/" reaches
// here too rather than being answered by a directory index.
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'next', 'index.html'));
});

// Listen with EADDRINUSE retry (v2.7.1).
//
// When triggered by /api/restart, the new child may try to bind before the
// previous process has fully released the port. Pre-v2.7.1 this caused the
// child to crash and the user to be left with zero servers running — visible
// as a stuck "restart" badge that never resolved after an update.
//
// The retry loop tolerates up to 6 seconds of port-hold (60 × 100ms). Any
// other listen error (permission denied, address unavailable, etc.) bails
// immediately rather than spinning indefinitely.
const MAX_BIND_RETRIES = 60;
const BIND_RETRY_DELAY_MS = 100;

// v3.0.1-beta.20: bind to the loopback interface only. Previously the server
// bound to 0.0.0.0 (all interfaces), so anyone on the same LAN/Wi-Fi could reach
// :3333 and hit unauthenticated endpoints (config, sync, ingest). The Curator is
// a single-user localhost app — 127.0.0.1 matches that intent and removes the
// LAN attack surface entirely.
const BIND_HOST = '127.0.0.1';

// id-keyed with a safe default (v3.15.x): a plain `a === 'gemini' ? X : Y`
// binary ternary has no third arm, so a third (or fourth) provider silently
// renders as whichever name sits in the "else" branch — the exact v3.10.1
// credential-crossing shape, here in a log line rather than a write. An
// unrecognised id must render its OWN id, never another provider's label.
// Object.hasOwn (not a bare `in`/index) so a garbage id like '__proto__' or
// 'constructor' can't resolve to an inherited Object.prototype member.
const PROVIDER_STARTUP_LABELS = Object.freeze({
  gemini:     '🟦 Gemini',
  anthropic:  '🟣 Anthropic',
  openrouter: '🟠 OpenRouter',
});
function providerStartupLabel(provider) {
  return Object.hasOwn(PROVIDER_STARTUP_LABELS, provider)
    ? PROVIDER_STARTUP_LABELS[provider]
    : `❓ ${provider}`;
}

let server;
function startListen(retriesLeft = MAX_BIND_RETRIES) {
  server = app.listen(PORT, BIND_HOST, () => {
    // Wiki health's Undo: at start, an undo a crash left part-way is finished and
    // copies older than 30 days expire. A list or undo also finishes a crashed undo,
    // and every Health action expires old copies again (src/brain/health-undo.js). Never throws.
    startHealthUndo();
    // Setup's copies of other applications' settings files (audit F3): kept 30
    // days for Undo, then removed — at start, and after every Setup run or undo
    // (src/brain/setup-install/runs.js pruneSetupBackups). Never throws.
    try { pruneSetupBackups(); } catch { /* never surfaces */ }
    // v4.12.0 (C-7): the free, local background Health scan for Home's "Not
    // checked" domains (idle-gated; never in tests unless CURATOR_BG_HEALTH=1,
    // never with CURATOR_NO_BG_HEALTH=1). Its timer is unref'd.
    try { startHealthBackground(); } catch { /* never surfaces */ }
    // v4.26.0: start lists older than 30 days; else only after a press (a GET writes nothing).
    import('./brain/start-list.js').then((m) => m.pruneLists()).catch(() => {});
    // v4.17.1 (F4): settings backups the retired installer left beside an agent harness's file, older than 30 days.
    try { startConfigBackupPrune(); } catch { /* never surfaces */ }
    // v4.17.1 (E1): keep Sync status readings (single flight, invalidated by
    // writes, git state and the folder watcher). CURATOR_STATUS_CACHE=0 turns it off.
    if (process.env.CURATOR_STATUS_CACHE !== '0') { try { enableSyncStatusCache(true); } catch { /* never surfaces */ } }
    // Constellation (2026-12-05): the map beside Ask's layout job — idle-gated,
    // one domain at a time in a worker thread; never in tests unless
    // CURATOR_BG_CONSTELLATION=1. Its timer is unref'd.
    try { startConstellationJobs(); } catch { /* never surfaces */ }
    // v4.13.0 (N-5): the opt-in automatic backup's 15-minute timer (each tick
    // checks the setting; off by default; push only; never in a test world).
    import('./brain/auto-backup.js').then((m) => m.startAutoBackup()).catch(() => {});
    // v4.18.0: the fast lane's tick (~90 s; each tick checks the per-computer
    // setting, OFF by default; never in a test world unless CURATOR_LANE_TIMER=1).
    import('./brain/lane.js').then(async (m) => {
      // v4.19.0: the same tick carries a Team project. What it brought is settled by
      // the APP (an accepted role enters the owner's record), never by the transport,
      // which an agent's process loads too. A backup can bring a Team project.
      const { widgetSignal, widgetListens } = await import('./brain/widget-signal.js');
      m.onTravel(async ({ lane, team, own } = {}) => {
        await settleAfterCheck((team && team.changed) || []);
        if (team && team.changed && team.changed.length) (await import('./brain/project-reads.js')).keepProjectReads();
        // Last: what the tick brought is settled, so the widget's one reading sees it.
        widgetSignal('travel', { lane, team, own });
      }, { wantsOwn: widgetListens });
      (await import('./brain/needs-summary.js')).onBackupSucceeded(() => m.wakeTravel());
      return m.startFastLane();
    }).catch(() => {});
    // v4.19.0 (F14): keep the proof of every read already in the usage log, so it
    // outlives the log. Once at start; later by each background needs run.
    import('./brain/project-reads.js').then((m) => m.keepProjectReads()).catch(() => {});
    // Retired-model migration (2026-10-08): move a stored build pick that names
    // a model the catalogue retired FORWARD to its successor, once, and record
    // the one-time note — before the first provider resolution below logs it.
    // Never throws (llm.js absorbs every error).
    try {
      const moved = migrateRetiredModelSelections();
      for (const n of moved) logInfo('server', `Retired model migrated: ${n.provider} ${n.from} → ${n.to}`);
    } catch { /* never surfaces */ }
    try {
      const { provider, model } = getProviderInfo();
      const providerLabel = providerStartupLabel(provider);
      console.log(`The Curator v${version} running at http://localhost:${PORT}`);
      console.log(`LLM provider: ${providerLabel}  |  model: ${model}`);
      console.log(`Log file: ${getLogFilePath()}`);
      logInfo('server', `The Curator v${version} started at http://localhost:${PORT} — provider: ${provider} · model: ${model}`);
    } catch (err) {
      console.log(`The Curator running at http://localhost:${PORT}`);
      console.warn(`⚠️  ${err.message}`);
      logWarn('server', `Started at http://localhost:${PORT}, but provider info could not be resolved: ${err.message}`);
    }

    // ── Announce this instance, and say who else is already here ────────────
    //
    // ADVISORY ONLY. This never refuses a start and never blocks a write —
    // two Curators over one knowledge folder is a configuration the
    // maintainer explicitly wants while both installs exist
    // (desktop/lib/port.js records that decision). What was missing was any
    // way for either copy to KNOW, which is how an ingest that failed and an
    // ingest that took an hour both read as "the app is broken".
    //
    // Registration happens INSIDE the listen callback, not at module scope,
    // for the same reason the OpenRouter auto-sync below does: the port is
    // only real once the bind succeeded, and a marker naming a port nothing
    // is listening on is worse than no marker. It is also the point at which
    // a bind RETRY has already resolved, so the recorded port is the one in
    // force.
    //
    // Fire-and-forget and cannot throw — instance-probe.js absorbs every
    // error and degrades to "nobody else is here". The wrapper turns a
    // getDomainsDir() refusal (the Windows app's unsafe-folder check, never
    // thrown elsewhere) into a rejection the .catch below absorbs, rather than
    // an exception out of the listen callback; the call itself is unchanged.
    (() => {
      try { return registerInstance({ domainsDir: getDomainsDir(), port: PORT, version }); }
      catch (err) { return Promise.reject(err); }
    })()
      .then(() => listOtherInstances(getDomainsDir()))
      .then((others) => {
        const who = describeOthers(others);
        if (!who) return;
        const msg = `Another Curator is already serving this knowledge folder (${who}). ` +
                    `Two copies writing at once can corrupt an ingest — quit one before ingesting.`;
        console.error(`[The Curator] ${msg}`);
        logWarn('server', msg);
      })
      .catch(() => { /* never surfaces — detection must not affect startup */ });

    // ── Keep the Claude Desktop launcher current ────────────────────────────
    //
    // A NO-OP IN REPO MODE — the capability says 'node-script', so this
    // returns `not-needed` having touched no filesystem path at all. In bundle
    // mode it rewrites a small shell shim naming the CURRENT app binary,
    // because the app is the only process that knows where it is and launch is
    // the only moment it is guaranteed to be running (src/brain/mcp-launcher.js
    // carries the full argument, including why shipping the shim and why
    // having the wizard write it are both wrong).
    //
    // It never throws — a failure here must never take the server down — and a
    // refusal (translocated app, Downloads) writes nothing and says why.
    try {
      const shim = ensureMcpLauncherShim();
      if (shim.reason === 'written') {
        logInfo('server', `MCP launcher written at ${shim.path}`);
      } else if (!shim.ok) {
        logWarn('server', `MCP launcher not written (${shim.reason}): ${shim.message}`);
      }
    } catch (err) {
      logWarn('server', `MCP launcher generation failed unexpectedly: ${err.message}`);
    }

    // ── Record each domain's identity colour (v3.76.0) ──────────────────────
    //
    // A domain's colour is RECORDED in its own folder, once, so adding or
    // deleting another domain never recolours it (src/brain/domain-identity.js).
    // The first boot of this version records every existing domain in name
    // order; afterwards this writes only for a domain that arrived without one
    // (made by hand, or by an older version on another Mac). Fire-and-forget;
    // it never throws.
    recordDomainIdentities()
      .then((written) => {
        if (written.length) logInfo('server', `Recorded identity colour for ${written.length} domain(s)`);
      })
      .catch(() => {});

    // Auto-open the browser when server starts (skip during restart — frontend reloads itself)
    // v3.87.0: per platform, as a program + argv (never a shell string) —
    // `open` on macOS, rundll32's URL handler on Windows, `xdg-open` on Linux.
    // planBrowserOpen returns null when CURATOR_NO_OPEN is set (it still wins)
    // or PORT is not a plain number. The callback swallows a missing opener.
    const openPlan = planBrowserOpen({ url: `http://localhost:${PORT}` });
    if (openPlan) {
      execFile(openPlan.file, openPlan.args, openPlan.options || {}, () => {});
    }

    // ── Refresh the OpenRouter model catalogue if it is absent or stale ──────
    //
    // WHY IT IS HERE, AFTER listen(), AND NOT AT MODULE SCOPE IN THE ROUTER.
    // The catalogue used to be populated ONLY by a user pressing Sync in
    // Settings: before that press chat offered the 5 hand-measured OpenRouter
    // routes, after it ~190, and nothing said which state you were in. A list
    // that is silently partial is worse than a short one, because the user
    // cannot tell it is partial.
    //
    // The trigger belongs to a SERVER BOOT, not to importing a module. Firing it
    // from `routes/config.js`'s module scope would make any suite that imports
    // that file for an unrelated helper reach the network and write a catalogue
    // sidecar into the real user-data directory — `test-beta10-fixes.js` does
    // exactly that import and does not isolate. Binding it to `listen()` makes
    // "only a real boot syncs" structural rather than a list of suites to
    // remember.
    //
    // Placed INSIDE the listen callback and never awaited, so it cannot delay
    // the port binding by a single millisecond. Every failure mode is absorbed
    // by `maybeAutoSyncOpenRouter` itself: it is key-gated config-only, it
    // defers to any write in flight, it cannot throw, and a failed or empty
    // fetch leaves the existing catalogue completely intact.
    // The SKIP is logged, not just the run. Two reasons, both practical:
    // a user asking "why is my OpenRouter model list short?" gets the answer
    // in the app's own log file (getLogFilePath() — see src/brain/logger.js;
    // this used to say /tmp/the-curator.log, which is a shell redirect the
    // AppleScript wrapper sets up, not anything the app itself owns, and
    // does not exist at all in a packaged bundle), and the call itself
    // becomes observable, which is the only way to see that this line is
    // still wired without standing up a network fetch at boot.
    maybeAutoSyncOpenRouter()
      .then(r => {
        if (r && !r.ran) {
          console.error(`[config] OpenRouter catalogue auto-sync skipped (${r.reason})`);
          logWarn('config', `OpenRouter catalogue auto-sync skipped (${r.reason})`);
        }
      })
      .catch(() => {});
  });

  server.on('error', err => {
    if (err.code === 'EADDRINUSE' && retriesLeft > 0) {
      // Port still held by the predecessor — wait briefly and retry. The
      // remaining-retries count is logged so the app's own log file (see
      // getLogFilePath() in src/brain/logger.js) shows how long the
      // previous process held on.
      console.error(`[server] Port ${PORT} busy, retrying in ${BIND_RETRY_DELAY_MS}ms (${retriesLeft} retries left)`);
      logWarn('server', `Port ${PORT} busy, retrying in ${BIND_RETRY_DELAY_MS}ms (${retriesLeft} retries left)`);
      setTimeout(() => startListen(retriesLeft - 1), BIND_RETRY_DELAY_MS);
    } else {
      console.error(`[server] Failed to bind port ${PORT}: ${err.code || ''} ${err.message}`);
      logError('server', `Failed to bind port ${PORT}: ${err.code || ''} ${err.message}`);
      process.exit(1);
    }
  });
}

startListen();
