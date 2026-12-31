/**
 * state-watch.js — one non-recursive watch on the settings folder.
 *
 * Notices two exact filenames in that folder, with separate timer state so
 * one cannot swallow the other:
 *   - `.curator-config.json` (Settings flip: trailing debounce)
 *   - `.mcp-usage.jsonl`     (optional: coalesced without starving — first event
 *                             arms the timeout, later ones while armed do nothing)
 *
 * The FOLDER, not the file: the settings file is written as a temporary file
 * plus a rename, and a watch on a file that is renamed over stops silently.
 * No second watch and no fallback poll.
 */

/** One save arrives as several events within a few milliseconds. */
export const DEBOUNCE_MS = 150;

/** Is this event about the named file itself (never its temporary file)? The event's type says nothing on macOS. */
export function isConfigEvent(filename, basename) {
  if (typeof filename !== 'string' || typeof basename !== 'string' || !filename || !basename) return false;
  return filename.split(/[\\/]/).filter(Boolean).pop() === basename;
}

/** `watch` is fs.watch. A folder that cannot be watched: the setting then needs a restart, nothing breaks. */
export function createConfigWatcher({
  dir, basename, watch, onChange,
  usageBasename = null, onUsageChange = null,
  setTimeout: setT = setTimeout, clearTimeout: clearT = clearTimeout,
}) {
  let watcher = null, timer = null, usageTimer = null;
  return {
    start() {
      if (watcher) return;
      try {
        watcher = watch(dir, { recursive: false }, (_type, filename) => {
          if (isConfigEvent(filename, basename)) {
            if (timer !== null) clearT(timer);
            timer = setT(() => { timer = null; onChange(); }, DEBOUNCE_MS);
          }
          if (usageBasename && typeof onUsageChange === 'function' && isConfigEvent(filename, usageBasename)) {
            if (usageTimer === null) {
              usageTimer = setT(() => { usageTimer = null; onUsageChange(); }, DEBOUNCE_MS);
            }
          }
        });
        // An 'error' nobody listens to would end the process.
        if (watcher && typeof watcher.on === 'function') watcher.on('error', () => {});
      } catch { watcher = null; }
    },
    stop() {
      if (timer !== null) { clearT(timer); timer = null; }
      if (usageTimer !== null) { clearT(usageTimer); usageTimer = null; }
      if (watcher) { try { watcher.close(); } catch { /* already gone */ } watcher = null; }
    },
  };
}
