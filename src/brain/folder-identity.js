/**
 * src/brain/folder-identity.js — v4.20.0 (F60): ARE TWO PATHS ONE FOLDER?
 *
 * A Mac and Windows do not distinguish `~/projects/x` and `~/Projects/x`, and a tool writes
 * whichever spelling it was opened with. `realpathSync` resolves links and KEEPS the
 * spelling it was given; `realpathSync.native` asks the file system, which answers
 * the one name that is stored. On a file system that does distinguish them, the
 * two names are two folders and the answer is two paths, so a real second copy stays one.
 * No I/O beyond that question; nothing on stdout.
 */
import path from 'node:path';
import { realpathSync } from 'node:fs';

/** The folder's one real path as stored on disk, or null when there is none. */
export function realFolder(p) {
  if (typeof p !== 'string' || !p) return null;
  try {
    const r = realpathSync.native(path.resolve(p));
    return r.replace(/[\\/]+$/, '') || r;
  } catch { return null; }
}

/** What to compare two folders by: the real path, or the given one where it does not exist. */
export function folderKey(p) { return realFolder(p) || path.resolve(String(p || '')); }

export function sameFolder(a, b) {
  const ra = realFolder(a);
  return ra !== null && ra === realFolder(b);
}

/** `p` as the disk spells it, when only upper and lower case (or accents' form) differ; a link keeps its own name. */
export function storedSpelling(p) {
  const r = realFolder(p);
  const flat = (x) => x.normalize('NFC').toLowerCase();
  return r !== null && flat(r) === flat(p) ? r : p;
}
