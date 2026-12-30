/**
 * Recoverable delete (v3.73.0) — MOVE a folder into The Curator's trash
 * instead of `rm -rf`-ing it.
 *
 * Used by `deleteDomain` (files.js), `deleteProject` and `deleteWorkStream`
 * (working-state.js). Listing, restoring and permanently deleting an entry
 * live in trash-items.js (v3.76.0, Settings › Trash).
 * The trash lives OUTSIDE the domains folder — see `getTrashDir()` in
 * paths.js for why that is load-bearing (Personal Sync's work-tree).
 *
 * A LEAF MODULE: it imports paths.js and node built-ins only, so both
 * files.js and working-state.js (which imports files.js) can use it without
 * a cycle. It never writes to stdout — the MCP reaches working-state.js.
 *
 * ── Two ways to move, and the one that is not atomic ──────────────────────
 *
 * `rename(2)` is one atomic step, and is what happens on every normal install:
 * the domains folder and the user-data dir sit on the same volume. A user who
 * pointed `domainsPath` at a USB stick or another volume gets EXDEV from
 * rename, and then the folder is COPIED into the trash and the original is
 * removed only after the copy completed. A copy that fails part-way removes
 * its own partial copy and leaves the original exactly where it was: the
 * failure direction is "nothing was deleted", never "half was".
 */

import { rename as fsRename, copyFile, cp, rm, rmdir, unlink, lstat, mkdir, readdir, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { createHash } from 'crypto';
import path from 'path';
import { getTrashDir } from './paths.js';

/** Filesystem-safe UTC stamp, second resolution: 2026-09-25T14-03-22Z. */
export function trashStamp(now = new Date()) {
  return now.toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/:/g, '-');
}

/**
 * The folder a delete will land in. Never an existing path: a second delete
 * in the same second (or a restored-then-deleted-again domain) gets `-2`,
 * `-3`, … rather than colliding.
 */
export function uniqueTrashPath(kind, baseName, now = new Date()) {
  const dir = path.join(getTrashDir(), kind);
  const stem = `${baseName}--${trashStamp(now)}`;
  let candidate = path.join(dir, stem);
  for (let i = 2; existsSync(candidate); i++) candidate = path.join(dir, `${stem}-${i}`);
  return candidate;
}

// ── WHAT IS IN A FOLDER, AS ONE WORD (v4.26.0) ───────────────────────────
//
// The delete card shows the server's preview of exactly what goes. The preview
// carries this word, the press sends it back, and a delete whose folder is not
// the previewed one any more is refused: nobody deletes what they did not see.

/** Every entry under `dir`: [{ rel, kind: 'd'|'f'|'l', size, ms }], sorted. A folder that cannot be read THROWS. */
export async function listTree(dir) {
  const out = [];
  const walk = async (rel) => {
    for (const e of await readdir(path.join(dir, rel), { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) { out.push({ rel: r, kind: 'd', size: 0, ms: 0 }); await walk(r); continue; }
      let st;
      try { st = await lstat(path.join(dir, r)); } catch (err) { if (err && err.code === 'ENOENT') continue; throw err; }
      out.push({ rel: r, kind: e.isFile() ? 'f' : 'l', size: st.size, ms: st.mtimeMs });
    }
  };
  await walk('');
  return out.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
}

const isHidden = (rel) => rel.split('/').some((x) => x.startsWith('.'));   // a lock, .DS_Store, .obsidian: not the person's

/** The word for what `dir` holds now: names, sizes and times of its files. Changes with every save. */
export async function folderBasis(dir) { return basisOf(await listTree(dir)); }

/** The word for one file now: size, time and name. Changes with every save. */
export async function fileBasis(filePath) {
  const st = await lstat(filePath);
  if (!st.isFile()) throw Object.assign(new Error('Not a regular file.'), { code: 'EINVAL' });
  return createHash('sha256').update(`f ${st.size} ${st.mtimeMs} ${path.basename(filePath)}\n`).digest('hex').slice(0, 32);
}

function basisOf(tree) {
  const h = createHash('sha256');
  for (const e of tree) if (!isHidden(e.rel) && e.kind !== 'd') h.update(`${e.kind} ${e.size} ${e.ms} ${e.rel}\n`);
  return h.digest('hex').slice(0, 32);
}

const sizesOf = (tree) => tree.map((e) => `${e.kind} ${e.kind === 'f' ? e.size : 0} ${e.rel}`).join('\n');

/** Refused: the folder is not what the person was shown. Nothing was deleted. */
export function changedError() {
  return Object.assign(new Error('This changed while the question was open, so nothing was deleted.'), { code: 'CHANGED' });
}

/** The copy in the Trash is whole, but a file of the original could not be taken away (another disk; a file a program holds open). */
export function leftBehindError() {
  return Object.assign(new Error('It is in the Trash, but not all of it could be taken away here. What is left is still in its place.'), { code: 'LEFT_BEHIND' });
}

/** Take away exactly the listed files, unchanged since, and then the folders that are empty. */
export async function __removeListed(dir, tree) {
  for (const e of tree) {
    if (e.kind === 'd') continue;
    const abs = path.join(dir, e.rel);
    try {
      const st = await lstat(abs);
      if (st.size === e.size && st.mtimeMs === e.ms) await unlink(abs);
    } catch (err) { if (!err || err.code !== 'ENOENT') throw err; }
  }
  for (const rel of [...tree.filter((e) => e.kind === 'd').map((e) => e.rel).reverse(), '']) {
    try { await rmdir(path.join(dir, rel)); } catch { /* not empty: something new is in it */ }
  }
}

/**
 * Move `src` to `dest` (which must not exist). `opts.rename` is a TEST-ONLY
 * seam — it lets a suite force the EXDEV path, which no single-volume test
 * machine can produce for real. Production callers never pass it.
 */
export async function __moveDirectory(src, dest, opts = {}) {
  const renameFn = typeof opts.rename === 'function' ? opts.rename : fsRename;
  await mkdir(path.dirname(dest), { recursive: true });
  try {
    await renameFn(src, dest);
    return { method: 'rename' };
  } catch (err) {
    if (!err || err.code !== 'EXDEV') throw err;
  }
  // Another volume. The copy is made under a dot name beside `dest` (never listed), so a crash in the middle leaves
  // no half entry; it gets its name only when it is whole. Then only what was copied is taken away from `src`:
  // a file saved there meanwhile is not in the copy, so it stays where it is.
  if ((await lstat(src)).isSymbolicLink()) throw new Error('A linked folder is not moved to another disk.');   // its real files would be taken away through the link
  const before = await listTree(src);
  // There is no look after this move (moveToTrash has one for a rename): what is copied and taken away is this list, so it is held against what was shown.
  if (typeof opts.expect === 'string' && opts.expect && basisOf(before) !== opts.expect) throw changedError();
  const part = path.join(path.dirname(dest), `.${path.basename(dest)}.partial`);
  try {
    await rm(part, { recursive: true, force: true });
    await cp(src, part, { recursive: true, errorOnExist: true, force: false, preserveTimestamps: true, verbatimSymlinks: true });
    if (sizesOf(await listTree(part)) !== sizesOf(before)) throw changedError();
    if (existsSync(dest)) throw Object.assign(new Error('The destination exists.'), { code: 'EEXIST' });
    await fsRename(part, dest);
  } catch (err) {
    try { await rm(part, { recursive: true, force: true }); } catch { /* best-effort */ }
    throw err;
  }
  try { await __removeListed(src, before); } catch { throw leftBehindError(); }
  return { method: 'copy' };
}

/** Move one file `src` to `dest` (which must not exist). Same EXDEV discipline as __moveDirectory. */
export async function __moveFile(src, dest, opts = {}) {
  const renameFn = typeof opts.rename === 'function' ? opts.rename : fsRename;
  await mkdir(path.dirname(dest), { recursive: true });
  try {
    await renameFn(src, dest);
    return { method: 'rename' };
  } catch (err) {
    if (!err || err.code !== 'EXDEV') throw err;
  }
  const st = await lstat(src);
  if (st.isSymbolicLink() || !st.isFile()) throw new Error('A linked file is not moved to another disk.');
  if (typeof opts.expect === 'string' && opts.expect && await fileBasis(src) !== opts.expect) throw changedError();
  const part = path.join(path.dirname(dest), `.${path.basename(dest)}.partial`);
  try {
    await rm(part, { force: true });
    await copyFile(src, part);
    if ((await lstat(part)).size !== st.size) throw changedError();
    if (existsSync(dest)) throw Object.assign(new Error('The destination exists.'), { code: 'EEXIST' });
    await fsRename(part, dest);
  } catch (err) {
    try { await rm(part, { force: true }); } catch { /* best-effort */ }
    throw err;
  }
  try {
    const now = await lstat(src);
    if (now.size === st.size && now.mtimeMs === st.mtimeMs) await unlink(src);
    else throw leftBehindError();
  } catch (err) {
    if (err && err.code === 'ENOENT') return { method: 'copy' };
    throw err && err.code === 'LEFT_BEHIND' ? err : leftBehindError();
  }
  return { method: 'copy' };
}

/**
 * The ORIGIN RECORD beside a trash entry (v3.76.0): `<trash>/<kind>/<id>.origin.json`.
 *
 * The folder name alone (`<domain>--<project>--<scope>--<stamp>`) cannot be
 * split back into its parts when a domain or a scope name itself contains
 * `--` — both are legal (a hand-made domain folder, a scope named
 * `a--b`). The record says exactly where the folder came from, so Settings ›
 * Trash can put it back. It sits BESIDE the folder, never inside it, so a
 * restored folder is byte-identical to the one that was deleted.
 *
 * Best-effort: a record that cannot be written costs only the exactness of a
 * later restore (trash-items.js falls back to reading the name), never the
 * delete itself.
 */
export function originRecordPath(entryPath) {
  return entryPath + '.origin.json';
}

/**
 * Move one folder into `<trash>/<kind>/<baseName>--<stamp>/`.
 * Returns the absolute path it now lives at.
 *
 * `opts.inside`: the folder goes one level lower, as `<entry>/<inside>/`, when it is only a part of what the entry is restored as.
 * `origin` (optional) — `{ domain, project?, scope? }`, written as the origin
 * record beside it (see originRecordPath).
 * `opts.expect` (v4.26.0) — the `folderBasis` the person was shown. Not the same any more: `code: 'CHANGED'`, nothing deleted.
 */
export async function moveToTrash(src, kind, baseName, origin, opts = {}) {
  const trashRoot = path.resolve(getTrashDir());
  const from = path.resolve(src);
  // A trash INSIDE the folder being deleted would move a folder into itself
  // (an install whose domainsPath is odd enough to contain the user-data
  // dir). Refuse rather than guess.
  if (trashRoot === from || trashRoot.startsWith(from + path.sep)) {
    throw new Error('Refusing to delete: the trash folder is inside the folder being deleted.');
  }
  const isFile = opts.file === true;
  const basisFn = isFile ? fileBasis : folderBasis;
  const expect = typeof opts.expect === 'string' && opts.expect ? opts.expect : null;
  if (expect && await basisFn(from) !== expect) throw changedError();
  const dest = uniqueTrashPath(kind, baseName);
  const into = isFile ? path.join(dest, path.basename(from)) : (opts.inside ? path.join(dest, opts.inside) : dest);
  // The record goes FIRST (v4.26.0): a crash right after the move still leaves an entry that knows where it belongs.
  if (origin && typeof origin === 'object') {
    try {
      await mkdir(path.dirname(dest), { recursive: true });
      await writeFile(originRecordPath(dest), JSON.stringify({
        version: 1, kind,
        domain: origin.domain ?? null,
        project: origin.project ?? null,
        scope: origin.scope ?? null,
        ...(kind === 'conversations' ? { conversation: origin.conversation ?? null } : {}),
        // v4.21.0 (F2): a project's code folder on THIS computer (the record left the settings with it; Restore puts it back).
        ...(kind === 'projects' && typeof origin.folder === 'string' && origin.folder ? { folder: origin.folder } : {}),
        ...(kind === 'projects' && Array.isArray(origin.knownCopies) && origin.knownCopies.length ? { knownCopies: origin.knownCopies } : {}),
        // AUDIT421 I5: the names it had before a rename are gone with it (project-names.js nameIsGone).
        ...(kind === 'projects' && Array.isArray(origin.formerNames) && origin.formerNames.length ? { formerNames: origin.formerNames } : {}),
        deletedAt: new Date().toISOString(),
      }, null, 2) + '\n', 'utf8');
    } catch { /* best-effort — see originRecordPath */ }
  }
  const dropRecord = async () => {
    await rm(originRecordPath(dest), { force: true }).catch(() => {});
    if (into !== dest) await rmdir(dest).catch(() => { /* not made, or something is in it */ });
  };
  let moved;
  try { moved = isFile ? await __moveFile(from, into, opts) : await __moveDirectory(from, into, opts); } catch (err) {
    if (!err || err.code !== 'LEFT_BEHIND') await dropRecord();   // that entry is in the Trash: it keeps the record of where it belongs
    throw err;
  }
  // A handoff is saved without a lock (working-state.js), so one can land between the look above and the move.
  // It is in the Trash then, whole; but nobody was shown it, so everything goes back, unless the place is taken again.
  if (expect && moved.method === 'rename' && await basisFn(into).catch(() => expect) !== expect && !existsSync(from)) {
    let back = false;
    try { await fsRename(into, from); back = true; } catch { /* it stays in the Trash */ }
    if (back) { await dropRecord(); throw changedError(); }
  }
  return dest;
}

/** How many regular files sit under `dir` (dot-files skipped), capped. */
export async function countFiles(dir, cap = 100000) {
  let n = 0;
  const stack = [dir];
  while (stack.length && n < cap) {
    const d = stack.pop();
    let entries;
    try { entries = await readdir(d, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      if (e.isDirectory()) stack.push(path.join(d, e.name));
      else if (e.isFile()) n++;
    }
  }
  return n;
}
