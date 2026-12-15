/**
 * browser-cache.js — the desktop app keeps NO web cache on disk, and removes the one it used to keep.
 *
 * THE FINDING (2026-12-15, an installed Mac app after some weeks of use): `Cache` in the app's data
 * folder held 842 MB in 23,174 files, and `Code Cache` another 32 MB in 7,712. Chromium keys its disk
 * cache by URL, and the URL carries the port, which is new at every launch (lib/port.js says why). So
 * no entry was ever used again, every launch stored the app's own JS and CSS once more, and the replies
 * of /api/wiki and /api/memory — the person's private text — were kept outside the knowledge folder.
 *
 * WHAT REPLACES IT
 *   · `--disable-http-cache` (a switch Electron reads when it builds a session, so it must be set
 *     before `ready`): no HTTP cache at all. A reload reads the files again from this computer's own
 *     loopback server. This is also what a correct refresh after an update needs.
 *   · `v8CacheOptions: 'none'` on the main window: no compiled copies of scripts in `Code Cache`,
 *     which are keyed by the same changing URL.
 *   · The server answers /api with `Cache-Control: no-store` (src/server.js), for every browser.
 *
 * WHY NOT A FIXED PORT: lib/port.js — it would bring back the collision with a checkout, and the
 * private replies would still be stored. WHY NOT A SIZE LIMIT: a small cache of private text is still
 * a copy of private text. WHY NOT a partition without a cache: it would be another session, with other
 * cookies and other local storage.
 *
 * THE OLD FOLDER IS REMOVED BY NAME, NOT BY session.clearCache(): with the cache switched off there
 * is no cache object left to clear. Nothing else has the folder open, so removing the files is safe.
 * "Once" needs no marker: the app no longer writes there, so the folder existing IS the work left to
 * do. A run cut short by a quit goes on at the next launch; afterwards each launch costs one lstat.
 *
 * Only Chromium's own names inside `Cache` are touched. Cookies, Local Storage, Session Storage and
 * every file of the app sit beside `Cache`, never inside it. A link in place of any folder is left alone.
 */
import { lstat, opendir, rm, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';

export const NO_HTTP_CACHE_SWITCH = 'disable-http-cache';
/** For the main window's webPreferences. */
export const MAIN_WINDOW_V8_CACHE = 'none';

export const OLD_CACHE_DIR = 'Cache';
/** What Chromium keeps inside `Cache`. Anything else found there is not ours to delete. */
export const OLD_CACHE_PARTS = Object.freeze(['Cache_Data', 'No_Vary_Search']);

/** After the window is up and its first readings are done. */
export const CLEANUP_DELAY_MS = 30_000;
/** Files removed before a pause: this process also serves the app, so it must not fill the fs threads. */
export const CLEANUP_BATCH = 100;
export const CLEANUP_PAUSE_MS = 50;

/** Call at module scope, before `ready`. */
export function disableHttpCache(app) {
  app.commandLine.appendSwitch(NO_HTTP_CACHE_SWITCH);
}

/** lstat: a link (or a Windows junction) is not a directory here. */
const isRealDir = async (p) => { try { return (await lstat(p)).isDirectory(); } catch { return false; } };

/**
 * Removes the old disk cache under `userDataDir`, a batch at a time. Never throws.
 * Resolves { found, removed, done }: `done` false when something could not be removed (next launch).
 */
export async function removeOldHttpCache(userDataDir, {
  batch = CLEANUP_BATCH,
  pauseMs = CLEANUP_PAUSE_MS,
  sleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref) t.unref(); }),
} = {}) {
  const out = { found: false, removed: 0, done: true };
  if (typeof userDataDir !== 'string' || !path.isAbsolute(userDataDir)) return out;
  const root = path.join(userDataDir, OLD_CACHE_DIR);
  if (!await isRealDir(root)) return out;
  out.found = true;
  for (const part of OLD_CACHE_PARTS) {
    const dir = path.join(root, part);
    if (!await isRealDir(dir)) continue;
    try {
      let n = 0;
      for await (const entry of await opendir(dir)) {
        if (entry.isDirectory()) continue;   // index-dir: small, removed with its parent below
        try { await unlink(path.join(dir, entry.name)); out.removed += 1; } catch { out.done = false; }
        n += 1;
        if (n % batch === 0) await sleep(pauseMs);
      }
      await rm(dir, { recursive: true, force: true });
    } catch { out.done = false; }
  }
  try { await rmdir(root); } catch { /* not empty: something there is not Chromium's, left alone */ }
  return out;
}

/**
 * One quiet pass after the start: the old HTTP cache, then Chromium's compiled-script cache, which it
 * still has open and therefore clears itself. Returns the timer's cancel function.
 */
export function scheduleCacheCleanup({
  userDataDir, session, log = () => {}, delayMs = CLEANUP_DELAY_MS, remove = removeOldHttpCache,
  setTimer = setTimeout, clearTimer = clearTimeout,
}) {
  const timer = setTimer(async () => {
    try {
      const r = await remove(userDataDir);
      if (r.found) log(`browser-cache: removed ${r.removed} files the app had cached on disk${r.done ? '' : ' (the rest at the next start)'}`);
    } catch { /* never surfaces */ }
    try { await session.clearCodeCaches({}); } catch { /* an API this build lacks, or nothing there */ }
  }, delayMs);
  if (timer && typeof timer.unref === 'function') timer.unref();
  return () => clearTimer(timer);
}
