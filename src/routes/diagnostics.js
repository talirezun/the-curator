/**
 * Self-diagnostics routes (v3.0.1-beta.23) — backs the Settings "System Check"
 * panel.
 *
 *   GET  /api/diagnostics/quick      — FREE local checks (no network, no API
 *                                      call).
 *   GET  /api/diagnostics/memory     — v4.20.0: heap and each named cache's
 *                                      entry count; content-free, read-only.
 *   POST /api/diagnostics/live       — OPT-IN: one tiny LLM call (~a fraction
 *                                      of a cent). POST so the beta.20
 *                                      cross-origin guard applies and the
 *                                      frontend gates it behind an explicit
 *                                      cost confirmation.
 *   POST /api/diagnostics/reveal-log — opens the app's own log file in
 *                                      Finder/Explorer. Same execFile('open',
 *                                      ['-R', path]) shape as the existing
 *                                      POST /api/mcp/reveal-config — no shell
 *                                      interpretation, and nothing
 *                                      user-supplied reaches it (the path is
 *                                      resolved server-side via
 *                                      src/brain/logger.js, never taken from
 *                                      the request). macOS-only, same as its
 *                                      sibling; not registered as a write
 *                                      (it changes nothing on disk).
 */
import express from 'express';
import { execFile as childExecFile } from 'child_process';
import { existsSync } from 'fs';
import path from 'path';
import { runQuickDiagnostics, runLiveApiCheck, describeLiveCheck } from '../brain/diagnostics.js';
import { getLogFilePath } from '../brain/logger.js';
import { spawnStats } from '../brain/git-limit.js';
import { idleCacheSizes, IDLE_RELEASE_MS } from '../brain/idle-caches.js';

const router = express.Router();

// v3.67.0, ADDITIVE: `liveCheck: {runsOn}` — the opt-in live check's run
// line, so the Settings panel stops carrying a hardcoded "$0.0001". Every
// field runQuickDiagnostics returns is unchanged. Still free: describeRun
// makes no network call.
// v4.17.1 (E10): the git children this app started since it started, by call
// site (`file.js:function subcommand`), how many run now, the limit and the
// slow-machine brake. Content-free: no path, argument or output. Read-only.
router.get('/spawns', (_req, res) => {
  res.json({ ok: true, ...spawnStats() });
});

// v4.20.0 (F67): what this long-running process holds. The runtime's own
// figures (bytes) and each named wiki-sized cache: its entry count, how long
// unused, how often released (src/brain/idle-caches.js). Content-free: no
// page, path or name of the person's data. Read-only, no timer, no write.
router.get('/memory', (_req, res) => {
  const m = process.memoryUsage();
  res.json({
    ok: true,
    process: { rss: m.rss, heapTotal: m.heapTotal, heapUsed: m.heapUsed, external: m.external, arrayBuffers: m.arrayBuffers },
    uptimeSeconds: Math.round(process.uptime()),
    releaseAfterMs: IDLE_RELEASE_MS,
    caches: idleCacheSizes(),
  });
});

router.get('/quick', async (_req, res) => {
  try {
    const result = await runQuickDiagnostics();
    res.json({ ...result, liveCheck: { runsOn: describeLiveCheck() } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/live', async (_req, res) => {
  try {
    const result = await runLiveApiCheck();
    res.json(result);
  } catch (err) {
    // runLiveApiCheck is designed not to throw, but stay defensive.
    res.status(500).json({ error: err.message });
  }
});

export function revealLogHandler(_req, res, deps = null) {
  const logPath = getLogFilePath();
  // v3.87.0: macOS-only, the v3.86.0 rule ("Reveal is macOS-only"). `open -R`
  // is Finder's; elsewhere the refusal names the file so it can be opened.
  const platform = (deps && deps.platform) || process.platform;
  if (platform !== 'darwin') {
    return res.status(501).json({
      ok: false,
      reason: 'unsupported',
      error: 'Showing a file in the file manager is only supported on macOS. ' +
             `The log file is: ${logPath}`,
      path: logPath,
    });
  }
  // The test seam: a suite passes a recorder; production gets child_process's.
  const execFile = (deps && deps.execFile) || childExecFile;
  // Same shape as POST /api/mcp/reveal-config: execFile (no shell), reveal
  // the file if it exists, otherwise its parent directory — a fresh install
  // that has never logged anything still has somewhere to point Finder at.
  const fileExists = existsSync(logPath);
  const args = fileExists ? ['-R', logPath] : [path.dirname(logPath)];
  execFile('open', args, (err) => {
    if (err) return res.status(500).json({ ok: false, error: err.message });
    res.json({ ok: true, revealed: fileExists ? logPath : path.dirname(logPath) });
  });
}

router.post('/reveal-log', (req, res) => revealLogHandler(req, res));

export default router;
