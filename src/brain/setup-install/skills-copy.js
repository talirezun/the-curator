/**
 * Setup installer — the SKILLS writer (`dir-copy`).
 *
 * Writes ONLY `<root>/my-curator/` and `<root>/curator-continuity/` (user
 * level, owner decision O11), where `<root>` is the harness's skills folder
 * from the verified location table. One `~/.agents/skills` copy serves Codex,
 * Cursor and OpenCode: the planner de-duplicates by target folder.
 *
 *   absent                                   → create (files 0644, folders 0755)
 *   equal to the shipped skill               → none
 *   every file equals a KNOWN SHIPPED version
 *     (this install's `skills/`, or any release
 *     listed in known-skills.json)            → replace: the old folder is copied
 *                                              into this run's backup first
 *   anything else (newer than this app, or the
 *     person edited it; v4.17.0: a version
 *     listed AFTER this app's copy too)       → refuse `skills_newer_or_changed`
 *                                              (v4.17.0; was `skills_changed`); only an
 *                                              explicit "Replace my copy"
 *                                              (`replaceEdited`) replaces it,
 *                                              old folder backed up the same way
 *   a link (the folder, a file in it, or a folder between home and the root)
 *                                            → refuse `symlink`
 *   outside the user folder                  → refuse `outside_home`
 *
 * The compare-and-swap is a TREE HASH (every file's relative path and sha256,
 * sorted): any file added, removed or changed after the preview refuses
 * `config_changed`. `.DS_Store`, `Thumbs.db` and `desktop.ini` are the OS's,
 * not the person's: they never make a folder "edited".
 *
 * known-skills.json is GENERATED from this repository's release tags (every
 * distinct version of each skill folder: `git ls-tree` + `git show` per tag,
 * sha256 of each file). Regenerate it in the release that changes a skill —
 * `node scripts/gen-known-skills.mjs` (`--check` is the offline test); the current
 * folder always counts as known whether or not it is listed. It is read
 * through `../skill-versions.js` (one reader for the installer and the Setup
 * check). v4.17.0 (A9): a version listed AFTER this app's copy is a newer
 * release, never replaced without the explicit Replace my copy.
 */
import { knownSkillVersions, readSkillStamp, compareSemver } from '../skill-versions.js';
import path from 'node:path';
import { ABSENT, P, backupBytes, isUnderHome, sha256, symlinkOnPath } from './common.js';

export const SKILL_NAMES = Object.freeze(['my-curator', 'curator-continuity']);
export const OS_FILES = Object.freeze(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
const MAX_FILES = 500;
const MAX_BYTES = 20 * 1024 * 1024;

export { knownSkillVersions, classifySkillFiles, USABLE_SKILL_STATUSES } from '../skill-versions.js';

/**
 * Every file under `dir`, read exactly: `{state: 'missing'|'ok'|'cant-read',
 * reason?, files: {rel: {sha, bytes}}, dirs: [rel]}`. A link anywhere inside
 * is `symlink`; anything not a file or folder is `not_regular`.
 */
export function listTree(dir, io, PP = path) {
  let st;
  try { st = io.lstat(dir); } catch (err) {
    return err && err.code === 'ENOENT' ? { state: 'missing', files: {}, dirs: [] } : { state: 'cant-read', reason: 'unopenable', files: {}, dirs: [] };
  }
  if (st.isSymbolicLink()) return { state: 'cant-read', reason: 'symlink', files: {}, dirs: [] };
  if (!st.isDirectory()) return { state: 'cant-read', reason: 'not_regular', files: {}, dirs: [] };
  const files = {};
  const dirs = [];
  let count = 0;
  let bytes = 0;
  const walk = (abs, rel) => {
    let names;
    try { names = io.readdir(abs).slice().sort(); } catch { throw Object.assign(new Error('x'), { why: 'unopenable' }); }
    for (const n of names) {
      const a = PP.join(abs, n);
      const r = rel ? `${rel}/${n}` : n;
      let s;
      try { s = io.lstat(a); } catch { throw Object.assign(new Error('x'), { why: 'unopenable' }); }
      if (s.isSymbolicLink()) throw Object.assign(new Error('x'), { why: 'symlink' });
      if (s.isDirectory()) { dirs.push(r); walk(a, r); continue; }
      if (!s.isFile()) throw Object.assign(new Error('x'), { why: 'not_regular' });
      if (++count > MAX_FILES) throw Object.assign(new Error('x'), { why: 'too_large' });
      let b;
      try { b = io.readFile(a); } catch { throw Object.assign(new Error('x'), { why: 'unopenable' }); }
      bytes += b.length;
      if (bytes > MAX_BYTES) throw Object.assign(new Error('x'), { why: 'too_large' });
      files[r] = { sha: sha256(b), bytes: b };
    }
  };
  try { walk(dir, ''); } catch (e) { return { state: 'cant-read', reason: e.why || 'unopenable', files: {}, dirs: [] }; }
  return { state: 'ok', files, dirs };
}

const isOsFile = (rel) => OS_FILES.includes(rel.split('/').pop());

/** The tree's compare-and-swap key: every file's path and hash, sorted. 'absent' for no folder. */
export function treeHash(tree) {
  if (!tree || tree.state === 'missing') return ABSENT;
  const lines = Object.keys(tree.files).sort().map((r) => `${r}\0${tree.files[r].sha}\n`).join('');
  return sha256(Buffer.from(`tree\n${lines}`, 'utf8'));
}

/** Content key ignoring the OS's own files (what "equal" means to a person). */
function contentKey(files) {
  return Object.keys(files).filter((r) => !isOsFile(r)).sort().map((r) => `${r}\0${files[r].sha ?? files[r]}`).join('\n');
}

/** Is every file of the installed folder a file of ONE known version, byte for byte? */
export function matchesKnownVersion(installed, versions) {
  const rels = Object.keys(installed).filter((r) => !isOsFile(r));
  if (!rels.length) return true; // an empty folder holds nothing the person wrote
  return versions.some((v) => rels.every((r) => v[r] !== undefined && v[r] === installed[r].sha));
}

/**
 * Plan one skill folder. `{action, reason?, basis, _source, replacingEdited?}`.
 * `root` is the harness's skills folder (absolute, from the location table).
 */
export function planSkillCopy({ name, root, home, skillsSource, io, platform, replaceEdited = false, known: knownIn = undefined }) {
  const PP = P(platform, home);
  if (!SKILL_NAMES.includes(name)) return { action: 'refuse', reason: 'no_writer' };
  const folder = PP.join(root, name);
  if (!isUnderHome(home, folder, platform)) return { action: 'refuse', reason: 'outside_home', folder };
  if (symlinkOnPath(home, folder, io, platform)) return { action: 'refuse', reason: 'symlink', folder };
  const src = skillsSource ? listTree(path.join(skillsSource, name), io) : { state: 'missing' };
  if (src.state !== 'ok' || !src.files['SKILL.md']) return { action: 'refuse', reason: 'skills_source_missing', folder };
  const cur = listTree(folder, io, PP);
  if (cur.state === 'cant-read') return { action: 'refuse', reason: cur.reason, folder, basis: null };
  const basis = treeHash(cur);
  if (cur.state === 'missing') return { action: 'add', basis, folder, _source: src.files };
  if (contentKey(cur.files) === contentKey(src.files)) return { action: 'none', basis, folder };
  const srcVersion = Object.fromEntries(Object.entries(src.files).map(([r, f]) => [r, f.sha]));
  // v4.17.0 (A9): only this app's copy and the versions shipped BEFORE it are
  // safe to replace. A copy equal to a LATER release (newer than this app)
  // is treated like the person's own: replacing it would be a downgrade.
  const known = (Array.isArray(knownIn) ? knownIn : knownSkillVersions()[name]) || [];
  const sameAsSrc = (v) => contentKey(v.files) === contentKey(src.files);
  const at = known.findIndex(sameAsSrc);
  const versions = [srcVersion, ...((at === -1 ? known : known.slice(0, at)).map((v) => v.files))];
  if (!matchesKnownVersion(cur.files, versions)) {
    // v4.17.0 (contract §3.5.2): the code is `skills_newer_or_changed`. With
    // the version stamp, a copy stamped LATER than this app's is known to be
    // newer: a replace then says plainly that it puts back an older copy.
    const stampOf = (f) => (f && f.bytes ? readSkillStamp(f.bytes.toString('utf8')) : null);
    const mine = stampOf(cur.files['SKILL.md']);
    const app = stampOf(src.files['SKILL.md']);
    const newer = !!mine && compareSemver(mine, app) > 0;
    if (!replaceEdited) return { action: 'refuse', reason: 'skills_newer_or_changed', basis, folder, installedVersion: mine, appVersion: app };
    return { action: 'update', basis, folder, replacingEdited: true, replacingNewer: newer, installedVersion: mine, appVersion: app, _source: src.files };
  }
  return { action: 'update', basis, folder, _source: src.files };
}

function removeListed(folder, tree, io, PP) {
  for (const rel of Object.keys(tree.files)) io.unlink(PP.join(folder, ...rel.split('/')));
  for (const rel of [...tree.dirs].sort((a, b) => b.length - a.length)) io.rmdir(PP.join(folder, ...rel.split('/')));
  io.rmdir(folder);
}

/** Remove the listed files whose bytes are the ones `ours` was writing; then empty folders. */
function removeOurs(folder, tree, ours, io, PP) {
  for (const [rel, f] of Object.entries(tree.files)) {
    const want = ours[rel];
    if (want && (want.sha || sha256(want.bytes)) === f.sha) io.unlink(PP.join(folder, ...rel.split('/')));
  }
  for (const rel of [...tree.dirs].sort((a, b) => b.length - a.length)) { try { io.rmdir(PP.join(folder, ...rel.split('/'))); } catch { /* not empty: kept */ } }
  try { io.rmdir(folder); } catch { /* not empty: kept */ }
}

function writeFiles(folder, files, io, PP, { fileMode = 0o644, dirMode = 0o755 } = {}) {
  io.mkdirp(folder, dirMode);
  for (const rel of Object.keys(files).sort()) {
    const parts = rel.split('/');
    if (parts.some((s) => !s || s === '.' || s === '..')) throw Object.assign(new Error('bad name'), { code: 'EBADNAME' });
    const abs = PP.join(folder, ...parts);
    io.mkdirp(PP.dirname(abs), dirMode);
    io.writeExclusive(abs, files[rel].bytes, fileMode);
  }
}

/** Copy a tree into `<runDir>/<slot>-skill-<name>/` (0700 folders, 0600 files) and verify it. */
export function backupTree(runDir, slot, name, tree, io) {
  const dest = path.join(runDir, `${String(slot).padStart(2, '0')}-skill-${name}`);
  io.mkdirp(runDir, 0o700);
  writeFiles(dest, tree.files, io, path, { fileMode: 0o600, dirMode: 0o700 });
  for (const d of tree.dirs) io.mkdirp(path.join(dest, ...d.split('/')), 0o700);
  const back = listTree(dest, io);
  if (back.state !== 'ok' || treeHash(back) !== treeHash(tree)) throw Object.assign(new Error('backup mismatch'), { code: 'EBACKUP' });
  return dest;
}

/**
 * Put `files` at `folder`, replacing what is there only while its tree hash
 * is `basis`. Order: re-list + CAS → backup of the old folder (verified) →
 * re-list + CAS → remove exactly the listed old files → write the new files →
 * read back. A failure after the old folder is removed puts the backup back.
 * Returns `{outcome, backup?, treeBefore, treeAfter}` or a refusal.
 */
export function replaceTree(item, files, { io, platform, home, runDir, slot }) {
  const PP = P(platform, home);
  const folder = item.file;
  if (symlinkOnPath(home, folder, io, platform)) return { outcome: 'refused', reason: 'symlink' };
  const cur = listTree(folder, io, PP);
  if (cur.state === 'cant-read') return { outcome: 'refused', reason: cur.reason };
  if (treeHash(cur) !== item.basis) return { outcome: 'refused', reason: 'config_changed' };
  let backup = null;
  if (cur.state === 'ok') {
    try { backup = backupTree(runDir, slot, path.basename(folder), cur, io); } catch { return { outcome: 'refused', reason: 'backup_failed' }; }
  }
  const again = listTree(folder, io, PP);
  if (again.state === 'cant-read' || treeHash(again) !== item.basis) return { outcome: 'refused', reason: again.reason || 'config_changed', backup };
  const want = treeHash({ state: 'ok', files: Object.fromEntries(Object.entries(files).map(([r, f]) => [r, { sha: f.sha || sha256(f.bytes) }])) });
  try {
    if (cur.state === 'ok') removeListed(folder, cur, io, PP);
    writeFiles(folder, files, io, PP);
  } catch {
    // Put the old folder back from the verified copy; best effort, said.
    // Audit L1: only the files THIS write made (byte-equal to what it was
    // writing) are removed; anything else that appeared in the folder in the
    // meantime is the person's and stays. Folders go only when empty.
    let restored = false;
    try {
      const partial = listTree(folder, io, PP);
      if (partial.state === 'ok') removeOurs(folder, partial, files, io, PP);
      if (cur.state === 'ok') { writeFiles(folder, cur.files, io, PP); for (const d of cur.dirs) io.mkdirp(PP.join(folder, ...d.split('/')), 0o755); }
      restored = true;
    } catch { restored = false; }
    return { outcome: 'refused', reason: 'write_failed', backup, restored };
  }
  const after = listTree(folder, io, PP);
  if (after.state !== 'ok' || treeHash(after) !== want) return { outcome: 'refused', reason: 'write_unverified', backup };
  return { outcome: cur.state === 'ok' ? 'written' : 'created', backup, shaBefore: treeHash(cur), shaAfter: want };
}

/** Remove a folder this app created, only while its tree hash is `expect`; backup first. */
export function removeTree(item, expect, { io, platform, home, runDir, slot }) {
  const PP = P(platform, home);
  const cur = listTree(item.file, io, PP);
  if (cur.state !== 'ok') return { outcome: 'refused', reason: cur.state === 'missing' ? 'changed_since' : cur.reason };
  if (treeHash(cur) !== expect) return { outcome: 'refused', reason: 'changed_since' };
  let backup;
  try { backup = backupTree(runDir, slot, path.basename(item.file), cur, io); } catch { return { outcome: 'refused', reason: 'backup_failed' }; }
  try { removeListed(item.file, cur, io, PP); } catch { return { outcome: 'refused', reason: 'write_failed', backup }; }
  return { outcome: 'removed', backup, shaBefore: expect, shaAfter: ABSENT };
}

/** Execute one planned skill copy. */
export function execSkillCopy(item, ctx) {
  return replaceTree(item, item._source, ctx);
}

// ─────────────────────────────────────────────────────────────────────────
// v4.18.0 (P8b): Remove from this computer — a skill folder comes out only
// when every file in it is a version The Curator SHIPPED (this app's copy or
// any release in known-skills.json; `matchesKnownVersion`). An edited copy is
// the person's and stays. Whether another connected harness reads the folder
// is the planner's question (plan.js planRemove), asked before this one.
// ─────────────────────────────────────────────────────────────────────────

/** → `{action: 'remove'|'none'|'keep'|'refuse', reason?, basis, folder}`. */
export function planSkillRemove({ name, root, home, skillsSource, io, platform, known: knownIn = undefined }) {
  const PP = P(platform, home);
  if (!SKILL_NAMES.includes(name)) return { action: 'refuse', reason: 'no_writer' };
  const folder = PP.join(root, name);
  if (!isUnderHome(home, folder, platform)) return { action: 'refuse', reason: 'outside_home', folder };
  if (symlinkOnPath(home, folder, io, platform)) return { action: 'refuse', reason: 'symlink', folder };
  const cur = listTree(folder, io, PP);
  if (cur.state === 'missing') return { action: 'none', basis: ABSENT, folder };
  if (cur.state === 'cant-read') return { action: 'refuse', reason: cur.reason, basis: null, folder };
  const basis = treeHash(cur);
  const src = skillsSource ? listTree(path.join(skillsSource, name), io) : { state: 'missing' };
  const versions = [];
  if (src.state === 'ok') versions.push(Object.fromEntries(Object.entries(src.files).map(([r, f]) => [r, f.sha])));
  const known = (Array.isArray(knownIn) ? knownIn : knownSkillVersions()[name]) || [];
  for (const v of known) if (v && v.files) versions.push(v.files);
  if (!versions.length || !matchesKnownVersion(cur.files, versions)) return { action: 'keep', reason: 'skills_edited', basis, folder };
  return { action: 'remove', basis, folder };
}
