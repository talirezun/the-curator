/**
 * src/brain/handoff-files.js — v4.24.1: KEEP EVERY HANDOFF IN FULL. Called by the store's save (working-state.js) after
 * current.md is written and before the journal line, by the MCP, the app and the CLI alike.
 *
 * A SAVE IS ONE APPEND, never read-change-write: several processes of one computer may save in the same moment. A
 * failure never fails the save; the caller writes `kept: false` and one note. Nothing a save does deletes or changes a
 * file that is there. Backup uses the second half: rewriteDay (its settle step), holdDays and releaseDays (git's own merge). Reachable from mcp/: never writes to stdout.
 */
import path from 'node:path';
import { constants as C, realpathSync } from 'node:fs';
import { open, lstat, stat, mkdir, link, rename, unlink, rm, rmdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { beforeAppend } from './atomic-write.js';
import { dayTitle, daySave, savesOfDay, splitDay, dayFileOf, TITLE_RE, HANDOFFS_DIRNAME } from './handoff-format.js';

/** A day file ends here (GitHub refuses a file over 100 MB, and with it the whole backup): then only headlines are kept. */
export const MAX_DAY_BYTES = 8 * 1024 * 1024;
const LOCKED = new Set(['EBUSY', 'EPERM', 'EACCES']);
const TRIES = 3;
const WAIT_MS = 60;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Test seams only.
let _platform = process.platform;
let _hook = null;   // async (step, file) => void, called between the steps
let _noLinks = false; // true: as on a disk without links; 'far': only from another disk
export function __setHandoffFilesForTest({ platform, hook, noLinks } = {}) { _platform = platform || process.platform; _hook = hook || null; _noLinks = noLinks || false; }
const at = async (step, file) => { if (_hook) await _hook(step, file); };

/** On Windows a file another program holds open answers with a lock for a moment. */
async function patient(fn) {
  for (let i = 1; ; i++) {
    try { return await fn(); } catch (err) {
      if (_platform !== 'win32' || i >= TRIES || !LOCKED.has(err && err.code)) throw err;
      await sleep(WAIT_MS);
    }
  }
}
const refuse = (reason) => Object.assign(new Error(reason), { keep: reason });

/** Does this folder hold what only a project has: a brief, a project.json, documents? */
export async function marksAProject(dir) {
  const is = async (n, kind) => { try { return (await lstat(path.join(dir, n)))[kind](); } catch { return false; } };
  return await is('project.md', 'isFile') || await is('project.json', 'isFile') || await is('foundations', 'isDirectory');
}
/**
 * Half-written copies a crash left here (Finder hides them): gone at the next write, once they are an hour old, by the
 * file and by the time in its name. (A second name of a day file has that file's own time, which may be hours ago.)
 */
const HALF_RE = /^\.tmp-\d+-(\d+)-[0-9a-f]{8}$/;
async function sweepHalfWritten(dir) {
  try {
    for (const n of await readdir(dir)) {
      const half = HALF_RE.exec(n); if (!half) continue;
      const f = path.join(dir, n); const st = await lstat(f);
      if (st.isFile() && Date.now() - Math.max(st.mtimeMs, Number(half[1])) > 60 * 60 * 1000) await unlink(f);
    }
  } catch { /* the next write tries again */ }
}

/**
 * Is this folder somebody's work stream or project called "handoffs"? Then nothing is written beside it.
 * (`<name>/<computer>/current.md`, or one level deeper.)
 */
export async function holdsHandoffsOfItsOwn(dir) {
  const dirs = async (d) => { try { return (await readdir(d, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => path.join(d, e.name)); } catch { return []; } };
  const has = async (d) => { try { return (await lstat(path.join(d, 'current.md'))).isFile(); } catch { return false; } };
  if (await marksAProject(dir)) return true;
  for (const a of await dirs(dir)) {
    if (await has(a)) return true;
    for (const b of await dirs(a)) if (await has(b)) return true;
  }
  return false;
}

/** The file, made with its title when it is missing. The title is whole from the first moment (a link to a finished file). */
async function makeFile(file, title) {
  try { const st = await lstat(file); if (!st.isFile()) throw refuse('not-a-file'); return; } catch (err) { if (err.keep || err.code !== 'ENOENT') throw err; }
  await beforeAppend(file, title);   // a new file is an append to nothing
  const tmp = path.join(path.dirname(file), `.tmp-${process.pid}-${Date.now()}-${randomBytes(4).toString('hex')}`);
  try {
    await writeFile(tmp, title, { flag: 'wx' });
    await link(tmp, file);
  } catch (err) {
    if (err.code === 'EEXIST') return;
    if (err.code === 'ENOSPC' || err.code === 'EROFS' || err.code === 'EACCES') throw err;
    // A disk without links (exFAT, some network folders).
    try { await writeFile(file, title, { flag: 'ax' }); } catch (e2) { if (e2.code !== 'EEXIST') throw e2; }
  } finally { await unlink(tmp).catch(() => {}); }
}

/** Append `buf` in one write. → the identity of the file it went into; `hold`: with the file still open (`fh`), for the caller to close. */
async function append(file, buf, max = MAX_DAY_BYTES, hold = false) {
  const fh = await open(file, C.O_WRONLY | C.O_APPEND | (C.O_NOFOLLOW || 0)); let held = false;
  try {
    const st = await fh.stat({ bigint: true });
    if (!st.isFile()) throw refuse('not-a-file');
    if (Number(st.size) + buf.length > max) throw refuse('too-large');
    await beforeAppend(file, buf);
    const { bytesWritten } = await fh.write(buf, 0, buf.length, null);
    if (bytesWritten !== buf.length) throw refuse('disk-full');
    held = hold;
    return { ino: st.ino, dev: st.dev, fh: held ? fh : null };
  } finally { if (!held) await fh.close(); }
}

/**
 * Keep one save. `resolve(rel)` → the absolute path inside the state folder, or null (working-state.js resolveInsideState,
 * the one way to a path there); `prefix` '' or '<project>/'. → { kept: true, file } or { kept: false, reason }. Never throws.
 * `once`: a save that may be handed in twice; a day that holds it already (same time, same text) is left as it is. An
 * ordinary save never reads the day first.
 */
export async function keepHandoff({ resolve, prefix, name, title, savedAt, doc, once = false }) {
  try {
    const rel = `${prefix}${HANDOFFS_DIRNAME}`;
    const dir = resolve(rel);
    if (!dir) return { kept: false, reason: 'unsafe-path' };
    // Never recursive: a project that was renamed or deleted a moment ago is not made again.
    try { await mkdir(dir); } catch (err) { if (err.code !== 'EEXIST') throw err; }
    if (!(await lstat(dir)).isDirectory()) return { kept: false, reason: 'not-a-folder' };
    if (await holdsHandoffsOfItsOwn(dir)) return { kept: false, reason: 'name-taken' };
    await sweepHalfWritten(dir);
    const file = resolve(`${rel}/${name}`);   // again, now that the folder is there
    if (!file || path.dirname(realOf(file)) !== realOf(dir)) return { kept: false, reason: 'unsafe-path' };
    const buf = Buffer.from(daySave(savedAt, doc), 'utf8');
    const ms = Date.parse(savedAt); const mine = savesOfDay(buf.toString('utf8'))[0].text.trimEnd();   // a merge takes the spaces at a text's end away
    if (once) {
      // The version of the app that wrote it is no other text: an update may stand between the two times.
      const bare = (t) => t.replace(/^(_Machine: .*) · Curator: [^ ·_\n]+_$/m, '$1_').trimEnd();
      let day = '';
      try { if ((await lstat(file)).isFile()) day = await patient(() => readFile(file, 'utf8')); } catch (err) { if (err.code !== 'ENOENT') throw err; }
      if (savesOfDay(day).some((x) => x.at === ms && bare(x.text) === bare(mine))) return { kept: true, file: name };
    }
    for (let i = 0; i < TRIES; i++) {
      await patient(() => makeFile(file, dayTitle(title.at || savedAt, title.label, title.machine)));
      await at('made', file);
      // The file stays open until its number was compared: a disk (ext4) gives the number of a file that is gone, and open
      // nowhere, to the next new one, so after two exchanges a file without this save could pass for the one written to.
      // Not on Windows: an open file cannot be replaced there. It can be deleted (NTFS; FAT and exFAT refuse it), but NTFS
      // does not give the number of a deleted file again, so the comparison below still sees it.
      let went;
      try { went = await patient(() => append(file, buf, MAX_DAY_BYTES, _platform !== 'win32')); } catch (err) { if (err.code === 'ENOENT') continue; throw err; }
      try {
        await at('appended', file);
        // Was the file replaced (a backup joined two versions) or deleted (Finder) while this was written? Then the save is
        // in the old one: it goes into the new one too, unless whoever replaced it carried it over.
        let now = null;
        try { now = await stat(file, { bigint: true }); } catch { now = null; }
        if (now && now.ino === went.ino && now.dev === went.dev) return { kept: true, file: name };
        if (now && savesOfDay(await readFile(file, 'utf8')).some((x) => x.at === ms && x.text.trimEnd() === mine)) return { kept: true, file: name };
      } finally { if (went.fh) await went.fh.close(); }
    }
    return { kept: false, reason: 'replaced' };
  } catch (err) {
    return { kept: false, reason: (err && (err.keep || err.code)) || 'io' };
  }
}
/** A path with its links followed as far as it exists (the last part may be new). */
function realOf(p) {
  try { return realpathSync(p); } catch { try { return path.join(realpathSync(path.dirname(p)), path.basename(p)); } catch { return path.resolve(p); } }
}

/** Why a text was not kept, in words for the note and the screen. */
export const NOT_KEPT_WORDS = Object.freeze({
  'too-large': 'this day’s file is full (8 MB)', ENOSPC: 'the disk is full', 'disk-full': 'the disk is full', EROFS: 'the folder is read-only',
  EACCES: 'the folder may not be written', EPERM: 'the file is held by another program', EBUSY: 'the file is held by another program',
  'name-taken': 'a project or a scope is called “handoffs” there', 'settings-unreadable': 'the settings file could not be read, so it is not known whether you want this',
});
export const notKeptWords = (reason) => NOT_KEPT_WORDS[reason] || 'the file could not be written';

/** Is the file still the one that was read, with at most saves added at its end? */
async function onlyGrew(file, fh, had) {
  try {
    const now = await stat(file, { bigint: true }); const st = await fh.stat({ bigint: true });
    return now.ino === st.ino && now.dev === st.dev && (await readFile(file)).subarray(0, had.length).equals(had);
  } catch (err) { if (err.code === 'ENOENT') return false; throw err; }
}
/** Of the saves in `tail`, those the file does not hold. */
async function notYetIn(file, tail) {
  let there = ''; try { there = (await readFile(file)).toString('latin1'); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  const key = (b) => b.raw.replace(/[\r\n]+$/, '');
  const have = new Set(splitDay(there).blocks.map(key)); const d = splitDay(tail.toString('latin1'));
  const more = d.blocks.filter((b) => !have.has(key(b)));
  return more.length || d.pre.trim() ? Buffer.from(d.pre + more.map((b) => b.raw).join(''), 'latin1') : null;
}
/**
 * Rewrite one day file while an agent may be adding to it (Backup's settle step, sync.js). `compute(bytes|null)` → the
 * new bytes, or null: the file goes. The old file stays open: what arrived in it between the reading and the exchange is
 * added to the new one, unless its writer has done so already; what arrives later its writer adds itself (keepHandoff
 * looks again after its write). A file a person changed or deleted since the reading is read again. → changed?
 */
export async function rewriteDay(file, compute) {
  await sweepHalfWritten(path.dirname(file));
  for (let round = 0; round < 5; round++) {
    let fh = null;
    try { fh = await open(file, C.O_RDONLY | (C.O_NOFOLLOW || 0)); } catch (err) { if (err.code !== 'ENOENT') throw err; }
    try {
      const had = fh ? await fh.readFile() : null;
      const next = await compute(had);
      if (had === null ? next === null : next !== null && next.equals(had)) return false;
      await at('computed', file);
      if (had !== null && !(await onlyGrew(file, fh, had))) continue;
      if (next !== null) {
        const [tmp, aside] = [0, 1].map(() => path.join(path.dirname(file), `.tmp-${process.pid}-${Date.now()}-${randomBytes(4).toString('hex')}`));
        await mkdir(path.dirname(file), { recursive: true });
        try {
          await writeFile(tmp, next, { flag: 'wx' });
          // Not there a moment ago: a save that has made it meanwhile is not overwritten, its text is read again.
          if (had === null) { try { await link(tmp, file); } catch (err) { if (err.code === 'EEXIST') continue; await writeFile(file, next, { flag: 'wx' }); } } else {
            try { await rename(tmp, file); } catch (err) {
              // Windows does not exchange a file that is open, not even by us: a second name keeps the old one readable.
              // Looked at again before every try: while we waited, an agent may have added its save and found the file in its place.
              if (_platform !== 'win32' || !LOCKED.has(err.code)) throw err;
              await fh.close(); fh = null;
              await link(file, aside).catch(() => {});   // a disk without links: only the look before each try
              let same = true;
              await patient(async () => {
                same = await readFile(file).then((b) => b.equals(had), (e) => { if (e.code === 'ENOENT') return false; throw e; });
                if (same) await rename(tmp, file);
              });
              if (!same) continue;
              fh = await open(aside, C.O_RDONLY).catch(() => null);
            }
          }
        } finally { for (const f of [tmp, aside]) await unlink(f).catch(() => {}); }
      } else await patient(() => unlink(file));
      await at('exchanged', file);
      if (fh && had) {
        const size = (await fh.stat()).size;
        if (size > had.length) {
          const tail = Buffer.alloc(size - had.length);
          const { bytesRead } = await fh.read(tail, 0, tail.length, had.length);
          const more = await notYetIn(file, tail.subarray(0, bytesRead));
          if (more) {
            const out = await open(file, C.O_WRONLY | C.O_APPEND | C.O_CREAT | (C.O_NOFOLLOW || 0), 0o644);
            try { await out.write(more, 0, more.length, null); } finally { await out.close(); }
          }
        }
      }
      return true;
    } finally { if (fh) await fh.close().catch(() => {}); }
  }
  return false;
}

// ── While git exchanges the files of a merge ─────────────────────────────
//
// Git looks whether a day file is unchanged, writes every file of the merge, and only then exchanges this one. A save in
// between goes into the old file, its writer still finds that file in its place and says `kept: true`, and then the file
// is gone. So Backup holds the old file by a second name (a link in the sync git folder: nothing is copied, nothing new
// stands in the knowledge folder) and adds what arrived in it since to the file that stands there after the merge. A link
// outlives a crash: the next press finishes it. No save ever waits for this, and nothing here fails a Backup.

const HELD_DIRNAME = 'curator-held';
const HELD_LIST = 'list.json';
const said = (what, err) => console.error(`[handoff-files] ${what}:`, String((err && (err.keep || err.code || err.message)) || err).slice(0, 200));

async function heldList(dir) {
  try { const l = JSON.parse(await readFile(path.join(dir, HELD_LIST), 'utf8')); return Array.isArray(l) ? l.filter((e) => e && dayFileOf(e.file) && /^[0-9a-f]{16}$/.test(e.held) && Number.isFinite(e.size) && (!e.beside || HALF_RE.test(e.beside))) : []; } catch { return []; }
}
/** Hold the day files `files` = [{ file, to }] (`file` under `root`; `to`: where the merge moves it, or null). → for releaseDays. */
export async function holdDays(gitDir, root, files) {
  const dir = path.join(gitDir, HELD_DIRNAME); const list = await heldList(dir); const open_ = [];
  for (const { file, to } of files) {
    const abs = path.join(root, file);
    try {
      const st = await lstat(abs); if (!st.isFile()) continue;
      const e = { file, to: to || null, size: st.size, held: randomBytes(8).toString('hex') };
      try {
        await mkdir(dir, { recursive: true });
        if (_noLinks) throw refuse('no-links');
        await link(abs, path.join(dir, e.held)); list.push(e);
      } catch (err) {
        // The knowledge folder on another disk, or one without links: the open file instead (it does not outlive a crash).
        // Not on Windows, where an open file can stop git from exchanging it: there the second name stands beside the file,
        // under a half-written copy's name, which Backup never sends. A disk without links: not held.
        if (_platform === 'win32') {
          if (_noLinks === true) throw err;
          // Named 30 days ahead: after a stop of the app it waits that long for the next Backup before the sweep takes it.
          e.beside = `.tmp-${process.pid}-${Date.now() + 30 * 86400e3}-${e.held.slice(0, 8)}`;
          await link(abs, path.join(path.dirname(abs), e.beside)); list.push(e); continue;
        }
        open_.push({ ...e, fh: await open(abs, C.O_RDONLY | (C.O_NOFOLLOW || 0)) });
      }
    } catch (err) { if (err.code !== 'ENOENT') said('a day file could not be held during the merge', err); }
  }
  if (list.length) await writeFile(path.join(dir, HELD_LIST), JSON.stringify(list)).catch((err) => said('the list of held day files could not be written', err));
  return [...list, ...open_];
}
/** After the merge (or, without `held`, after a crash in one): what was saved into a held file since goes into the one that stands there now. */
export async function releaseDays(gitDir, root, held = null) {
  const dir = path.join(gitDir, HELD_DIRNAME); const left = [];
  for (const e of held || await heldList(dir)) {
    try {
      const at = e.beside ? path.join(root, path.dirname(e.file), e.beside) : path.join(dir, e.held);
      const old = e.fh ? await e.fh.stat({ bigint: true }) : await stat(at, { bigint: true });
      if (Number(old.size) > e.size) await addSince(root, e, old, e.fh ? await e.fh.readFile() : await readFile(at));
      if (e.beside) {
        await unlink(at);
        // Git could not take a renamed project's old folder away while this stood in it: gone when empty.
        try { await rmdir(path.dirname(at)); await rmdir(path.dirname(path.dirname(at))); } catch { /* not empty */ }
      }
    } catch (err) {
      if (err.code !== 'ENOENT') { said('a save made during the merge could not be added yet', err); if (!e.fh) left.push(e); }
    } finally { if (e.fh) await e.fh.close().catch(() => {}); }
  }
  try {
    if (left.length) await writeFile(path.join(dir, HELD_LIST), JSON.stringify(left)); else await rm(dir, { recursive: true, force: true });
  } catch (err) { said('the held day files could not be put away', err); }
}
async function addSince(root, e, old, bytes) {
  const since = splitDay(bytes.subarray(e.size).toString('latin1')).blocks;
  if (!since.length) return;
  let file = null;
  for (const p of [e.file, e.to]) {
    if (file || !p || !dayFileOf(p)) continue;
    try { const st = await lstat(path.join(root, p), { bigint: true }); if (st.isFile()) { if (st.ino === old.ino && st.dev === old.dev) return; file = path.join(root, p); } } catch (err) { if (err.code !== 'ENOENT') throw err; }
  }
  if (!file) {
    // Deleted on the other computer: as in every merge, what was saved since stays, alone.
    file = path.join(root, e.file); await mkdir(path.dirname(file), { recursive: true });
    const title = splitDay(bytes.toString('latin1')).pre.split('\n').find((l) => TITLE_RE.test(l));
    await makeFile(file, Buffer.from(title ? title + '\n' : '', 'latin1'));
  }
  // By its time: one that is there in other words was changed by a person since.
  const have = new Set(splitDay((await readFile(file)).toString('latin1')).blocks.map((b) => b.at));
  const more = since.filter((b) => !have.has(b.at));
  if (more.length) await patient(() => append(file, Buffer.from('\n' + more.map((b) => b.raw).join(''), 'latin1'), Infinity));
}
