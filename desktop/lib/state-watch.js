/**
 * state-watch.js — notice that the widget was switched on or off in Settings,
 * without a restart. Since v4.19.0 that is ALL it watches: the widget itself has no
 * file watch, no timer and no reading of its own (lib/tray-reader.js).
 *
 * One non-recursive watch on one folder with an exact file name. The FOLDER, not
 * the file: the settings file is written as a temporary file plus a rename, and a
 * watch on a file that is renamed over stops silently. No fallback poll: a missed
 * change costs one restart, and a poll would cost something all day.
 */

/** One save arrives as several events within a few milliseconds. */
export const DEBOUNCE_MS = 150;

/** Is this event about the settings file itself (never its temporary file)? The event's type says nothing on macOS. */
export function isConfigEvent(filename, basename) {
  if (typeof filename !== 'string' || typeof basename !== 'string' || !filename || !basename) return false;
  return filename.split(/[\\/]/).filter(Boolean).pop() === basename;
}

/** `watch` is fs.watch. A folder that cannot be watched: the setting then needs a restart, nothing breaks. */
export function createConfigWatcher({ dir, basename, watch, onChange, setTimeout: setT = setTimeout, clearTimeout: clearT = clearTimeout }) {
  let watcher = null, timer = null;
  return {
    start() {
      if (watcher) return;
      try {
        watcher = watch(dir, { recursive: false }, (_type, filename) => {
          if (!isConfigEvent(filename, basename)) return;
          if (timer !== null) clearT(timer);
          timer = setT(() => { timer = null; onChange(); }, DEBOUNCE_MS);
        });
        // An 'error' nobody listens to would end the process.
        if (watcher && typeof watcher.on === 'function') watcher.on('error', () => {});
      } catch { watcher = null; }
    },
    stop() {
      if (timer !== null) { clearT(timer); timer = null; }
      if (watcher) { try { watcher.close(); } catch { /* already gone */ } watcher = null; }
    },
  };
}
