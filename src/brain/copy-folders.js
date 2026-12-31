/**
 * src/brain/copy-folders.js — v4.26.1: is a project folder gone from this disk?
 * No git, no timer, no cache. Only ENOENT/ENOTDIR or a non-directory counts as
 * gone; a permission/IO error, an unmounted volume or a network share that does
 * not answer keeps the notice.
 */
import { statSync } from 'node:fs';

function mountMissing(p) {
  const s = String(p || '');
  const win = /^([A-Za-z]:)[\\/]/.exec(s);
  const share = /^(?:\\\\|\/\/)([^\\/]+)[\\/]([^\\/]+)/.exec(s);   // \\server\share
  if (share) {
    try { return !statSync('\\\\' + share[1] + '\\' + share[2] + '\\').isDirectory(); } catch (err) { return !!(err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')); }
  }
  if (win) {
    try { return !statSync(win[1] + '\\').isDirectory(); } catch (err) { return !!(err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')); }
  }
  const posix = /^(\/Volumes\/[^/]+|(?:\/run)?\/media\/[^/]+\/[^/]+|\/net\/[^/]+|\/mnt\/[^/]+)(?:\/|$)/.exec(s);
  if (posix) {
    try { return !statSync(posix[1]).isDirectory(); } catch (err) { return !!(err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')); }
  }
  return false;
}

/** True only when `folder` is absent (ENOENT/ENOTDIR or not a directory) on a mounted disk. */
export function folderGone(folder) {
  if (typeof folder !== 'string' || !folder) return false;
  if (mountMissing(folder)) return false;
  try {
    return !statSync(folder).isDirectory();
  } catch (err) {
    return !!(err && (err.code === 'ENOENT' || err.code === 'ENOTDIR'));
  }
}
