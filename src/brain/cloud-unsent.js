/**
 * src/brain/cloud-unsent.js: the saves this computer took from the person's own server, until GitHub has them. It keeps
 * their whole texts, remembers what each of them changed in the knowledge folder, and puts that back.
 *
 * WHY PUT BACK. A save becomes pages here, and the pages go to GitHub with the next backup. When GitHub has something new
 * before that, the pages that were not sent go back to what stood there before, git merges, and they are made again on top.
 *
 * WHAT MUST NEVER HAPPEN, the worst first:
 *   1. One word that the person wrote is gone.
 *   2. The text of a save is in no file and in no record.
 *   A page of a save that stays although it could have gone is a small thing. So in every doubt a file stays as it is.
 *
 * ONE PRINCIPLE: a file is only ever replaced when every sign in it is known to come from here. Before each write of a save
 * the recorder notes the SHA-256 of what stands there and of what will be written. Later the file goes back from what was
 * written to what stood there, only while it still IS exactly what was written. Nobody asks who edited it, or when, or how:
 * a text nobody noted is his, and it stops the way back at that place. His edits before, between and after the saves, a stop
 * in the middle of a write, a pull, an edit from another computer: all of them are this one case.
 *
 * A PIECE is what one save did to one file without anybody in between: what stood there (`start`), then each text the save
 * wrote. The text of `start` is copied, once per piece. When the file is none of those texts any more, somebody else wrote,
 * and the next write of the save begins a new piece with a new copy: his text is the `start` of that one.
 *
 * WHAT LIES WHERE, all of it outside the knowledge folder, for this user only (0600, folders 0700):
 *   <server>/<number>/save.json             the save as the server gave it
 *   <server>/<number>/<folder>.files.jsonl  one line per write, see above; <folder> stands for ONE knowledge folder
 *   <server>/<number>/<folder>.his          he deleted a page of it: this save stays, also when he makes a new page of that name
 *   <server>/<number>/first.json, undone    what was fixed at the first try; he took this save back himself
 *   copies/<sha>                            texts that stood in a file, each once
 *   put-back.<folder>.json                  the mark: what is being put back right now
 *   open-group.<folder>.json                the saves whose records are not all on the disk yet, and the old texts, see A GROUP
 *   beside.<folder>.json                    texts, perhaps his, that gave way when a group was put back; see settleBeside()
 *   laid.<folder>.json                      which of these texts were laid beside a page, and of which save it is: for Look
 *   <server>/.damaged-…                     a text that could not be read; it is asked for again
 *   .damaged-put-back.… .damaged-open-group.…   a copy of a mark or a group's file that could not be read
 *   <server>/.lost-<number>                 what else stood in the record of such a save, until its text is here again
 *   <folder> is in the names so that nothing done in one knowledge folder is ever put into another. The same folder under
 *   another path (renamed, or a drive mounted under another name) is found again, see here().
 *
 * A GROUP. To have each record forced to the disk by itself cost 14 forced writes per save. So the saves are made 25 at a time:
 *   - openGroup(): BEFORE the first write of the group, one file with the numbers of its saves and the old text (or "not there")
 *     of each file they are expected to change is forced. The texts of these saves are forced before it.
 *   - Each write is in the same order as ever, and awaited, only not forced. A file that the list does not name, or that holds a
 *     text nobody noted: its copy and its line are forced before that one write, as without a group. So no rule here depends on
 *     the list being right.
 *   - closeGroup(): every record is forced once, then the kept lines, then the ledger. Only then the file gives way to the next one; and before
 *     the last one goes, every page the press wrote is forced, once.
 *   When that file is still there at the next start, the group is put back WHOLE and made again. Killed: every line is there, the
 *   system had it. After a power cut (the computer was started since) lines can be missing: only for the saves of that group a
 *   torn record is none, and a file whose text no line explains gets its old text from the group's file. Its present text may be
 *   his. It is kept, and laid beside the file as `….kept-…` when a line of it is missing after the saves were made again.
 *   The files of the earlier groups of the same press are looked at the same way.
 *
 * A STOP ANYWHERE (the program is killed, the power goes):
 *   - While a save is made: the copy and the line are written BEFORE the write of the file; forced, see A GROUP. So the file is what was noted, before or
 *     after; both are known. A line without its end was never followed by its write.
 *   - While it is put back: first the mark is on the disk, with the whole plan: for each file which text it is now and which
 *     it becomes. A second start carries out THAT plan and makes no new one. A new plan would take the pages that are gone
 *     already for pages the person deleted, and would take the rows of the index out twice.
 *   - The order: mark, files, ledger lines, kept lines, `onLines`, records, copies, mark. Were the lines first, a page would
 *     stand there that no ledger names and that is made a second time. Were the records first, nobody could put the rest back.
 *
 * WHAT ONLY THE CALLER CAN KEEP, and what breaks without it:
 *   - First sent() with what the fetched `main` proves, for every server, then putBack() on the SAME opened object. A save that GitHub has already
 *     would lose its pages and its line here, nobody would make it again, and the next backup would delete it there. So
 *     putBack() refuses (`ask-github-first`) when a finished save was not asked about since it was made.
 *   - Put back BEFORE the merge and before the app's own commit. After it every changed file is a stranger's: all of it stays,
 *     and the saves are made a second time beside their first pages.
 *   - The recorder here is the innermost one. Inside the function given to make() no other may be opened: it would be asked
 *     in place of this one, and those writes are not known here.
 *   - The line in the ledger comes AFTER the pages. A line without pages is a text the server may let go for nothing. (A line
 *     is also how a page he deleted is told from one that was never written.)
 *   - One press at a time: keep(), make(), putBack() and sent() never side by side, in one process or in two. Nothing here
 *     locks; made and put back at once, a page would stand there that the ledger does not name.
 *   - A folder made by a save that was stopped before its first file is not known here. An empty one is for the caller.
 *   - `elsewhere` in the answer of putBack(): folders in which it was stopped and that are not this one. Somebody has to say so.
 *
 * WHAT IS NOT KNOWN HERE, none of it a loss of his words:
 *   - After a stop the second start cannot tell "not back yet" from "back, then deleted by him" for a page a save had removed:
 *     it comes back once more. And a page he deletes between the two starts does not keep its save: that one is made again.
 *   - A power cut, and another time zone before the next start: one handoff can stand in two day files.
 *   - A clock that was set by more than a minute is taken for a power cut. Then it is only more careful.
 *   - He edited a file after the power cut, in the group that was open: his text lies beside the file, not in it.
 *   - On a disk that does not tell `Page.md` from `page.md`, two saves with these two names: the text of the first stays.
 *   - A file that cannot be written stops it at every start, with an error, until it is repaired.
 *   - A mark or a group's file that cannot be read (a damaged disk) says nothing any more: see `isSent` at putBack(). A page he deleted
 *     since the last put-back then comes back, and a page torn by a power cut stays as it is where the group's file is lost: the save is made again beside it.
 *
 * Nothing is printed. Checked by scripts/test-cloud-unsent.js, the groups by scripts/test-cloud-group.js.
 */

import os from 'node:os';
import path from 'node:path';
import { realpathSync } from 'node:fs';
import { open, readFile, readdir, lstat, stat, mkdir, rename, rm, rmdir, unlink, realpath } from 'node:fs/promises';
import { createHash, randomBytes } from 'node:crypto';
import { writeRecorder, WIN_RENAME_LOCK_CODES, WIN_RENAME_BACKOFF_MS } from './atomic-write.js';
import { cloudLedgerPath, cloudSavesDir } from './paths.js';
import { localDateStamp } from './local-date.js';
import { readLedger, readKept } from './cloud-ledger.js';
import { classifyLeftOut } from './sync-safety.js';
import { findLostLines } from './page-merge.js';

export class UnsentError extends Error {
  constructor(code, message) { super(message); this.name = 'UnsentError'; this.code = code; }
}
const fail = (code, message) => { throw new UnsentError(code, `cloud-unsent: ${message}`); };

const SERVER_RE = /^[a-z0-9][a-z0-9-]{2,62}$/;
const NUMBER_RE = /^\d{10,16}$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const COPIES = 'copies';
const FIELDS = ['n', 'at', 'app', 'tool', 'brain', 'project', 'scope', 'sha', 'body'];
/** A brain without its CLAUDE.md is in no list, and its pages with it. So these three go last, or not at all. */
const OF_A_BRAIN = ['wiki/index.md', 'wiki/log.md', 'CLAUDE.md'];
/** The folders createDomain makes. In a brain that stays they may be empty; any other empty folder was there for a file. */
const OWN_FOLDERS = new Set(['raw', 'conversations', 'wiki', 'wiki/entities', 'wiki/concepts', 'wiki/summaries']);

const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isFilled = (v) => typeof v === 'string' && v.trim() !== '';
const isNumber = (v) => Number.isSafeInteger(v) && v >= 1;
const isStand = (v) => v === null || (typeof v === 'string' && SHA_RE.test(v));   // the sha of a file's bytes, null: no file
const folderName = (n) => String(n).padStart(10, '0');
const keyOf = (s) => `${s.server} ${s.n}`;
const nameOf = ({ server, n }) => ({ server, n });
const isMissing = (err) => err.code === 'ENOENT' || err.code === 'ENOTDIR';

// ── Files, through to the disk ───────────────────────────────────────────────

async function syncDir(dir) {
  try { const fh = await open(dir, 'r'); try { await fh.sync(); } finally { await fh.close(); } } catch { /* not every disk lets a folder be synced */ }
}
/** What is written in the file by now is on the disk when this returns. One that is gone needs nothing. */
async function syncFile(file) {
  let fh; try { fh = await open(file, 'r+'); } catch (err) { if (isMissing(err)) return; throw err; }
  try { await fh.sync(); } finally { await fh.close(); }
}
/** The same for a page of his: opened as far as reading goes (Windows forces nothing that is not open for writing). One nobody may open, a page he
 *  made read-only for instance, stays as the system will write it: it must not hold every backup up. */
async function syncPage(file) {
  let fh; try { fh = await open(file, process.platform === 'win32' ? 'r+' : 'r'); } catch { return; }
  try { await fh.sync(); } finally { await fh.close(); }
}
/** `fn` for each of them, a few side by side. */
async function few(list, fn) { const rest = [...list]; await Promise.all(Array.from({ length: 4 }, async () => { while (rest.length) await fn(rest.shift()); })); }
/** On Windows a virus scanner or an editor holds a file for a moment. */
async function patient(fn) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (err) {
      if (process.platform !== 'win32' || !WIN_RENAME_LOCK_CODES.includes(err.code) || i >= WIN_RENAME_BACKOFF_MS.length) throw err;
      await new Promise((r) => setTimeout(r, WIN_RENAME_BACKOFF_MS[i]));
    }
  }
}
let count = 0;
/**
 * The old file or the whole new one, and the new one is on the disk when this returns. `still`: asked with everything ready,
 * right before the exchange; false: nothing is changed. `dirs`: the folder is put there, and the caller syncs it; `files`: the file too. The name is the one the app knows as half written (sync-safety.js).
 */
export async function writeThrough(file, data, { mode = 0o600, time = null, still = null, dirs = null, files = null } = {}) {
  const tmp = path.join(path.dirname(file), `.tmp-${process.pid}-${++count}-${randomBytes(4).toString('hex')}`);
  try {
    const fh = await open(tmp, 'wx', mode);
    try {
      await fh.writeFile(data);
      if (time !== null) await fh.utimes(time / 1000, time / 1000);
      if (!files) await fh.sync();
    } finally { await fh.close(); }
    if (still && !(await still())) { await unlink(tmp).catch(() => {}); return false; }
    await patient(() => rename(tmp, file));
  } catch (err) { await unlink(tmp).catch(() => {}); throw err; }
  files?.add(file);
  if (dirs) dirs.add(path.dirname(file)); else await syncDir(path.dirname(file));
  return true;
}
/** What stands there: { sha: null } for no file. A link or a folder is no text of anybody that could be copied: it throws. */
async function standOf(file) {
  let st;
  try { st = await lstat(file); } catch (err) { if (isMissing(err)) return { sha: null, bytes: null }; throw err; }
  if (!st.isFile()) fail('not-a-file', 'a link or a folder stands where a file should be');
  const bytes = await readFile(file);
  return { sha: sha256(bytes), bytes, time: st.mtimeMs, mode: st.mode & 0o777 };
}
/** The same for looking only: what is no file is a text nobody knows (undefined), and so it stays. */
async function look(file) {
  try { return await standOf(file); } catch (err) { if (err.code === 'not-a-file') return { sha: undefined, bytes: null }; throw err; }
}
const bytesOf = async (file) => { try { return await readFile(file); } catch (err) { if (isMissing(err)) return null; throw err; } };
const namesIn = async (dir) => { try { return await readdir(dir, { withFileTypes: true }); } catch (err) { if (isMissing(err)) return []; throw err; } };

// ── The index ────────────────────────────────────────────────────────────────

const isIndex = (rel) => /^[^/]+\/wiki\/index\.md$/.test(rel);
const linesOf = (text) => text.split(/(?<=\n)/);
const rowOf = (line) => line.replace(/\r?\n$/, '');
function rowsIn(bytes) {
  const rows = new Map();
  if (bytes) for (const l of linesOf(bytes.toString('utf8')).map(rowOf)) if (l.includes('[[')) rows.set(l, (rows.get(l) || 0) + 1);
  return rows;
}
/** The rows a write adds: [row, how often it stood there before, how often after]. */
function newRows(before, after) {
  const was = rowsIn(before), will = rowsIn(after);
  // A row that is gone was perhaps written anew in other words, and the new one is then his row. Taken out, it would be lost.
  for (const [row, times] of was) if ((will.get(row) || 0) < times) return [];
  return [...will].filter(([row, times]) => times > (was.get(row) || 0)).map(([row, times]) => [row, was.get(row) || 0, times]);
}
/**
 * The index without the rows of these pieces (the last one first). Of equal rows the last goes, and never one more than
 * there are above what stood there BEFORE the save: he can have the same row himself. Per save a row counts once, however
 * often the save was tried. Bytes that are no UTF-8 would not survive the way through a text: then nothing is taken out.
 */
function withoutRows(bytes, pieces) {
  const lines = linesOf(bytes.toString('utf8'));
  if (!Buffer.from(lines.join(''), 'utf8').equals(bytes)) return bytes;
  const saves = new Map();   // save → row → { had, times }
  for (const p of pieces) {
    if (!saves.has(keyOf(p))) saves.set(keyOf(p), new Map());
    const mine = saves.get(keyOf(p));
    for (const [row, had, has] of p.rows) {
      const r = mine.get(row);
      // The pieces come last first: the earliest `had` is the one before the save.
      mine.set(row, { had, times: Math.max(r ? r.times : 0, has - had) });
    }
  }
  for (const rows of saves.values()) for (const [row, { had, times }] of rows) {
    for (let i = 0; i < times; i++) {
      const at = lines.map((l, k) => (rowOf(l) === row ? k : -1)).filter((k) => k >= 0);
      if (at.length <= had) break;
      lines.splice(at.at(-1), 1);
    }
  }
  return Buffer.from(lines.join(''), 'utf8');
}

// ── One line of the record of a save ─────────────────────────────────────────

/** A path that cannot lead out of the knowledge folder. */
const isPath = (p) => isFilled(p) && !p.split('/').some((s) => !s || s === '.' || s === '..');
/** `t`: the order of the pieces of all saves, see nextTime(). */
const isStep = (o) => isObject(o) && isPath(o.path) && isStand(o.was) && isStand(o.will)
  && Number.isFinite(o.t) && (o.time === undefined || Number.isFinite(o.time))
  && (o.rows === undefined || (Array.isArray(o.rows) && o.rows.every((r) => Array.isArray(r) && typeof r[0] === 'string' && Number.isSafeInteger(r[1]) && Number.isSafeInteger(r[2]))));

/**
 * The lines, and how many bytes of them are whole. A last line without its end is not counted: its write never began. `isOpen`: a
 * save of a group that was not closed. After a power cut anything can stand behind its last good line, and none of it was promised.
 */
function stepsIn(bytes, isOpen = false) {
  const steps = []; let whole = 0;
  for (let end; (end = bytes.indexOf(0x0a, whole)) >= 0; whole = end + 1) {
    let o = null;
    try { o = JSON.parse(bytes.toString('utf8', whole, end)); } catch { /* stays null */ }
    // Passed over, the file it names would look like one that no save touched.
    if (isStep(o)) steps.push(o); else if (isOpen) break; else fail('unsent-damaged', 'a line that says what a save changed cannot be read');
  }
  return { steps, whole };
}
/** Later than every line there is, also when the clock was put back: in a wrong order the wrong save would count as deleted. */
let lastTime = 0;
const nextTime = () => { lastTime = Math.max(Date.now(), lastTime + 1); return lastTime; };

/** The pieces of one save: { path, start, texts, last, rows, t, time }. */
function piecesOf(steps) {
  const pieces = [], open_ = new Map();
  for (const s of steps) {
    let p = open_.get(s.path);
    if (!p || s.piece) { p = { path: s.path, start: s.was, texts: new Set([s.was]), last: s.was, rows: [], t: s.t, time: s.time ?? null, isBase: !!s.base }; pieces.push(p); open_.set(s.path, p); }
    p.texts.add(s.will); p.last = s.will; p.rows.unshift(...(s.rows || []));
  }
  return { pieces, open: open_ };
}

/** `bootedAt`: when this computer was started, in ms. `whereIs(id)`: the folder of the brain with this id now, or null (folderNow() of the gate); a brain he renamed after a stop is found by it. */
export function openUnsent({ dir, base, installId, bootedAt = Date.now() - os.uptime() * 1000, whereIs = async () => null } = {}) {
  for (const p of [dir, base]) if (typeof p !== 'string' || !path.isAbsolute(p)) fail('bad-folders', 'the folder of the records and the knowledge folder must be given, as absolute paths');
  const ledgerFile = cloudLedgerPath(base, installId);
  if (!ledgerFile) fail('bad-folders', 'the id of this computer is missing');
  const inBase = path.relative(path.resolve(base), path.resolve(dir));
  // There a backup would send the texts to GitHub, and the records would be put back like pages.
  if (!inBase || (!inBase.startsWith('..') && !path.isAbsolute(inBase))) fail('bad-folders', 'the records must not lie in the knowledge folder');

  const copies = path.join(dir, COPIES);
  const idOf = new Map();   // a brain's folder in the records → its id
  let moved = new Map();   // while a group is put back: a brain's folder in the records → its folder now
  const nowAt = (rel) => { const [brain, ...rest] = rel.split('/'); return [moved.get(brain) ?? brain, ...rest].join('/'); };
  const abs = (rel) => path.join(base, ...nowAt(rel).split('/'));
  const saveDir = (server, n) => path.join(dir, server, folderName(n));

  /** The folders the records speak of: { key, path, id, saves, isMark }. */
  async function knownFolders() {
    const known = [];
    const add = (key, text, more) => { let o = null; try { o = JSON.parse(text); } catch { /* it is said where the file is read */ } if (isObject(o?.folder)) known.push({ key, path: o.folder.path, id: o.folder.id, ...more(o) }); };
    for (const e of await namesIn(dir)) {
      const m = /^(put-back|open-group)\.([0-9a-f]{12})\.json$/.exec(e.name);
      if (m) add(m[2], await readFile(path.join(dir, e.name), 'utf8'), (o) => ({ isMark: m[1] === 'put-back', saves: Array.isArray(o.saves) ? o.saves.map(keyOf) : [] }));
    }
    for (const f of await folders([])) for (const e of await namesIn(saveDir(f.server, f.n))) {   // a stray one stops the press, not the name of this folder
      const m = /^([0-9a-f]{12})\.files\.jsonl$/.exec(e.name);
      if (!m) continue;
      const text = await readFile(path.join(saveDir(f.server, f.n), e.name), 'utf8');
      add(m[1], text.split('\n', 1)[0], () => ({ isMark: false, saves: [keyOf(f)] }));
      for (const [, t] of text.matchAll(/"t":(\d+)/g)) lastTime = Math.max(lastTime, Number(t));
    }
    return known;
  }
  const isFolder = async (p) => { try { return (await lstat(p)).isDirectory(); } catch { return false; } };

  /**
   * This knowledge folder: { key, path, id }, `key` its name in our files. A path alone is no name: after a rename a putting
   * back that was stopped would be forgotten, with half of the pages gone and their lines still in the ledger. It is the same
   * folder when the disk's own number for it is the same. Another number at the same path is another folder, made there after
   * the first one was moved. Only where there is no number the path decides. And a drive can give new numbers: so also when
   * the old folder is nowhere and the ledger IN this one names the saves of the record.
   */
  let place = null;
  async function here() {
    if (group && place) return place;   // needFolder() looks for each save whether it is still this one
    let real, id = null, ino = null;
    try {
      real = await realpath(base); const st = await stat(real, { bigint: true });
      ino = String(st.ino); if (st.birthtimeNs > 0n) id = `${ino}.${st.birthtimeNs}`;
    } catch { real = path.resolve(base); }
    if (place && place.path === real && place.ino === ino) return place;
    const known = await knownFolders();
    let hit = known.find((k) => id !== null && k.id === id) || known.find((k) => (id === null || !k.id) && k.path === real);
    if (!hit && known.length) {
      const named = new Set(readLedger((await bytesOf(ledgerFile))?.toString('utf8') ?? '').lines.map(keyOf));
      for (const k of known) {
        if (!k.saves.some((x) => named.has(x))) continue;
        let gone = true; for (const o of known) if (o.key === k.key && o.path !== real && await isFolder(o.path)) gone = false;
        if (gone) { hit = k; break; }
      }
    }
    const nameFrom = (text) => sha256(text).slice(0, 12);
    // The name made from this path can belong to a folder that stood here before and lies elsewhere now.
    const key = hit ? hit.key : known.some((k) => k.key === nameFrom(real)) ? nameFrom(`${real}\n${id}`) : nameFrom(real);
    place = { key, path: real, id, ino };
    return place;
  }
  const folderOf = ({ path: p, id }) => ({ path: p, id });
  const stepsFile = async (server, n) => path.join(saveDir(server, n), `${(await here()).key}.files.jsonl`);
  const hisFile = async (server, n) => path.join(saveDir(server, n), `${(await here()).key}.his`);
  const markFile = async () => path.join(dir, `put-back.${(await here()).key}.json`);
  const groupFile = async () => path.join(dir, `open-group.${(await here()).key}.json`);

  // ── A group of saves ───────────────────────────────────────────────────────

  /** While a group is made: what of the records is written and not yet forced to the disk. */
  let group = null, sizes = null;
  const pages = new Set();   // what the groups of this press wrote in the knowledge folder, see forcePages()
  const closed = [];   // the saves of the groups before it: their notes are on the disk, their pages perhaps not yet
  /** This computer's own ledger and kept files, by their path from the folder of the ledgers on: how long each is. The ledger comes last. */
  async function ownSizes() {
    const root = cloudSavesDir(base), out = {};
    for (const rel of [...(await namesIn(path.join(root, 'kept'))).filter((e) => e.name.endsWith(`.${installId}.jsonl`)).map((e) => `kept/${e.name}`), path.basename(ledgerFile)]) {
      try { out[rel] = (await stat(path.join(root, rel))).size; } catch (err) { if (!isMissing(err)) throw err; }
    }
    return out;
  }
  /**
   * From here to closeGroup() what is written about these saves [{ n, sha }] is in its old order, but not forced to the disk one
   * by one. This file says so, and is there before the first of it. `expected`: the files they will most likely change. What
   * stands in them now goes into it too: so after a power cut the group goes back WHOLE, also where a note was lost, and only
   * then it is made again. A write to any other file has its old text and its note forced first, see Recorder.note().
   * The texts of the saves are forced before this file: keep() does not do that, and once a line speaks of a save nobody asks
   * the server for it again. `expected`: Map path → the id of its brain.
   */
  async function openGroup(server, saves, expected = new Map()) {
    sizes = await ownSizes();
    const files = [], texts = new Map(), boxes = saves.map(({ n }) => saveDir(server, n));
    await few(boxes, async (box) => { await syncFile(path.join(box, 'save.json')); await syncDir(box); });
    await syncDir(path.join(dir, server));
    for (const [rel, brain] of expected) {
      if (!isPath(rel)) continue;
      // What cannot be read, a link or a folder: as one that was not expected. Should it stop a save, it stops only that one.
      const now = await look(abs(rel)).catch(() => null);
      if (!now || now.sha === undefined) continue;
      files.push({ path: rel, sha: now.sha, brain, ...(now.bytes ? { time: now.time, text: now.bytes.toString('base64') } : {}) }); texts.set(rel, new Set([now.sha]));
    }
    await writeThrough(await groupFile(), JSON.stringify({ v: 1, folder: folderOf(await here()), booted: Math.round(bootedAt), saves: saves.map(({ n, sha }) => ({ server, n, sha })), closed, was: sizes, files }));
    group = { texts, saves: saves.map(({ n }) => ({ server, n })), files: new Set(), dirs: new Set(boxes) };
  }
  async function force() {
    await few(group.files, syncFile); await few(group.dirs, syncDir);
    group.files.clear(); group.dirs.clear();
  }
  /** The records first, then the kept lines, then the lines that speak of them. Can be asked again when it threw.
   *  `isLast`: no group comes after it. Else its file stays until that of the next one takes its place, so that at no moment there is none. */
  async function closeGroup({ isLast = true } = {}) {
    if (group) await seal();
    if (isLast && closed.length) { await forcePages(); await rm(await groupFile(), { force: true }); await syncDir(dir); }
  }
  /** The pages, each once, with their names and those of the folders above them. Until the last group's file goes it stands for them; after it
   *  nothing tells any more that one may be torn, and its line says `made`. */
  async function forcePages() {
    const dirs = new Set(['']); for (const rel of pages) for (let d = path.posix.dirname(rel); d !== '.'; d = path.posix.dirname(d)) dirs.add(d);
    await few(pages, (rel) => syncPage(abs(rel))); await few(dirs, (d) => syncDir(d ? abs(d) : base)); pages.clear();
  }
  async function seal() {
    await force();
    const now = await ownSizes(), root = cloudSavesDir(base), isNew = (rel) => now[rel] !== sizes[rel];
    const kept = Object.keys(now).filter((rel) => rel.startsWith('kept/') && isNew(rel)), ledger = path.basename(ledgerFile);
    if (kept.length) { await few(kept, (rel) => syncFile(path.join(root, rel))); await syncDir(path.join(root, 'kept')); }
    if (isNew(ledger)) { await syncFile(ledgerFile); await syncDir(root); }
    closed.push(...group.saves); group = null;
  }
  /** The group a stop left open: { saves: Map key → { server, n, sha }, was, files: Map path → { sha, time, text }, isCut }, or null. `isCut`: the computer was started since, so notes can be missing.
   *  `young`: the saves whose pages the power can have taken: these, and after a cut those of the groups before. */
  async function readGroup() {
    const bytes = group ? null : await bytesOf(await groupFile());
    if (bytes === null) return null;
    let g = null; try { g = JSON.parse(bytes.toString('utf8')); } catch { /* stays null */ }
    if (!isObject(g) || g.v !== 1 || !isObject(g.was) || !Array.isArray(g.saves) || !Array.isArray(g.closed) || !g.closed.every((s) => isObject(s) && SERVER_RE.test(s.server) && isNumber(s.n)) || !Array.isArray(g.files) || !g.files.every((f) => isObject(f) && isPath(f.path) && isStand(f.sha)) || !g.saves.every((s) => isObject(s) && SERVER_RE.test(s.server) && isNumber(s.n) && SHA_RE.test(s.sha))) fail('unsent-damaged', 'the file of an open group cannot be read');
    // A clock that was set makes it look like a cut: then it is only more careful.
    const isCut = !(Math.abs(g.booted - bootedAt) < 60000);
    return { ...g, saves: new Map(g.saves.map((s) => [keyOf(s), s])), files: new Map(g.files.map((f) => [f.path, f])), isCut, young: new Set([...g.saves, ...(isCut ? g.closed : [])].map(keyOf)) };
  }
  const isOpen = async () => (await readGroup()) !== null;
  /** The same, also when its file cannot be read: then every save here is taken for one of it, for the power can have taken a record too. What nobody noted stays. */
  async function leftOpen(isLost = false) {
    try { const left = await readGroup(); if (left || !isLost) return left; } catch (err) { if (err.code !== 'unsent-damaged') throw err; }
    return { saves: new Map((await folders([])).map((f) => [keyOf(f), { ...f, sha: null }])), was: await ownSizes(), files: new Map(), closed: [], isCut: false, young: new Set(), isLost: true };
  }
  /** A copy under its own name. The file itself blocks everything until the new plan has taken its place, so a stop in between forgets nothing. */
  async function copyAside(file) { const bytes = await bytesOf(file); if (bytes) await writeThrough(path.join(dir, `.damaged-${path.basename(file)}-${sha256(bytes).slice(0, 8)}`), bytes); }

  // ── The saves ──────────────────────────────────────────────────────────────

  async function read(server, n) {
    if (typeof server !== 'string' || !SERVER_RE.test(server) || !isNumber(n)) fail('no-such-save', 'no such save');
    const bytes = await bytesOf(path.join(saveDir(server, n), 'save.json'));
    if (bytes === null) return fail('no-such-save', `save ${n} is not here`);
    let s = null; try { s = JSON.parse(bytes.toString('utf8')); } catch { /* stays null */ }
    if (!isObject(s) || s.n !== n || sha256(`${s.tool}\n${s.brain}\n${s.body}`) !== s.sha) fail('unsent-damaged', `the record of save ${n} cannot be read`);
    return s;
  }
  const isThere = async (server, n) => { try { return await read(server, n); } catch (err) { if (err.code === 'no-such-save') return null; throw err; } };

  const homes = new Set();   // servers whose folder is surely on the disk
  async function keep(server, saves) {
    const list = Array.isArray(saves) ? Array.from(saves) : null;
    if (typeof server !== 'string' || !SERVER_RE.test(server) || server === COPIES || !list) fail('bad-saves', 'the name of the server or the list of saves is none');
    for (const s of list) {
      if (!isObject(s) || !isNumber(s.n) || !['at', 'app', 'tool', 'brain'].every((k) => isFilled(s[k])) || typeof s.body !== 'string'
        || !['project', 'scope'].every((k) => s[k] === undefined || s[k] === null || typeof s[k] === 'string')) fail('bad-saves', 'one of them is no save');
      if (sha256(`${s.tool}\n${s.brain}\n${s.body}`) !== s.sha) fail('text-damaged', `the text of save ${s.n} is not the one its sum was made of`);
    }
    // All are looked at before the first is written: the caller then knows that none of a refused list was taken.
    const known = new Map();
    for (const s of list) {
      const there = known.get(s.n) || await isThere(server, s.n);
      if (there && there.sha !== s.sha) fail('other-text', `there is another text under number ${s.n}`);
      if (!there) known.set(s.n, s);
    }
    const home = path.join(dir, server);
    if (known.size && !homes.has(server)) {
      for (const d of [home, copies]) await mkdir(d, { recursive: true, mode: 0o700 });
      await syncDir(dir); homes.add(server);
    }
    for (const s of known.values()) {
      // Whole or not there: a folder without its text would be "cannot be read" at every later look.
      const half = path.join(home, `.new-${randomBytes(6).toString('hex')}`);
      await mkdir(half, { mode: 0o700 });
      // Not forced: the server lets a text go only by a line on GitHub, and before a line stands openGroup() has forced it. The day of
      // a note is fixed here: in another time zone the same note would go into a second file.
      await writeThrough(path.join(half, 'save.json'), `${JSON.stringify({ ...Object.fromEntries(FIELDS.map((k) => [k, s[k] ?? null])), day: localDateStamp(new Date(s.at)) })}\n`, { files: new Set(), dirs: new Set() });
      // Its record was here, only the text was lost: the text goes back into it.
      if (await isFolder(lostDir(server, s.n))) {
        await patient(() => rename(path.join(half, 'save.json'), path.join(lostDir(server, s.n), 'save.json'))); await rmdir(half);
        await patient(() => rename(lostDir(server, s.n), saveDir(server, s.n)));
      } else await patient(() => rename(half, saveDir(server, s.n)));
    }
    if (known.size) await syncDir(home);
    return list.length;
  }

  /**
   * The folders of the saves, in order. What begins with a dot is half made or half removed (keep, sent). What the system or
   * a sync tool puts here (desktop.ini) is passed over, but never a save under another name (`0000000001 (copy)`): that is said.
   * `strays`: these go in there instead, as { server, name }.
   */
  async function folders(strays = null) {
    const out = [];
    for (const s of (await namesIn(dir)).filter((e) => e.isDirectory() && e.name !== COPIES && !e.name.startsWith('.'))) {
      for (const e of await namesIn(path.join(dir, s.name))) {
        if (e.name.startsWith('.') || !e.isDirectory()) continue;
        if (SERVER_RE.test(s.name) && NUMBER_RE.test(e.name) && folderName(Number(e.name)) === e.name) out.push({ server: s.name, n: Number(e.name) });
        else if ((await namesIn(path.join(dir, s.name, e.name))).some((f) => f.name === 'save.json')) strays?.push({ server: s.name, name: e.name }) ?? fail('unsent-damaged', 'a save lies here under a name that is none');
      }
    }
    return out.sort((a, b) => (a.server < b.server ? -1 : a.server > b.server ? 1 : a.n - b.n));
  }
  /** One save with what it changed in this knowledge folder. `left`: the group a stop left open. `cut`: what its lines are without a torn end. */
  async function entryOf({ server, n, save = null }, left, { key }) {
    const mine = left?.saves.get(keyOf({ server, n }));
    try { save ??= await read(server, n); } catch (err) {
      if (!['no-such-save', 'unsent-damaged'].includes(err.code)) throw err;
      if (!mine) fail('unsent-damaged', `the text of save ${n} is missing or cannot be read`);
      save = { ...Object.fromEntries(FIELDS.map((k) => [k, null])), n, sha: mine.sha };   // the power went before it was on the disk; the server has it
    }
    const box = saveDir(server, n), bytes = await bytesOf(path.join(box, `${key}.files.jsonl`)), { steps, whole } = bytes ? stepsIn(bytes, !!mine) : { steps: [] };
    return { server, n, save, undone: await bytesOf(path.join(box, 'undone')) !== null, his: await bytesOf(path.join(box, `${key}.his`)) !== null, cut: bytes && whole < bytes.length ? bytes.subarray(0, whole) : null, ...piecesOf(steps) };
  }
  async function entries(left) {
    left ??= await leftOpen();
    const all = new Map((await folders()).map((f) => [keyOf(f), f]));
    for (const [key, s] of left?.saves ?? []) if (!all.has(key)) all.set(key, nameOf(s));   // its folder went with the power: its line may stand
    const at = await here(), out = []; for (const f of all.values()) out.push(await entryOf(f, left, at));
    return out;
  }
  /**
   * A text that cannot be read, and that somebody still has, is put aside, so that the server is asked for it again: a record
   * without a line, for the server lets nothing go before that; and one with a line, unless it only waits and is on GitHub
   * already (`isProven(server, n)`): then the server may have let it go, and this stops, for a person to look at.
   * `isAll`: isProven knows what GitHub has; without that nothing is thrown away.
   */
  async function tidy({ isProven = () => true, isAll = false } = {}) {
    const left = await readGroup(), states = await ownStates(), waits = new Set();
    for (const f of await folders([])) if (!left?.saves.has(keyOf(f)) && !(states.get(keyOf(f))?.includes('waits') && isProven(f.server, f.n)) && await asideIfLost(f)) if (states.get(keyOf(f))?.every((s) => s === 'waits')) waits.add(keyOf(f));
    // Its line goes too: sent, the server would let the text go, and no page was ever made of it. Not while a group is open: that one knows its own lines by their place.
    if (waits.size && !left) await dropWaiting(waits);
    // One that waits here for its text, and that GitHub has by now.
    for (const s of await namesIn(dir)) for (const e of SERVER_RE.test(s.name) ? await namesIn(path.join(dir, s.name)) : []) {
      const n = Number(/^\.lost-(\d+)$/.exec(e.name)?.[1]);
      if (n && isAll && states.has(`${s.name} ${n}`) && isProven(s.name, n)) await rm(path.join(dir, s.name, e.name), { recursive: true, force: true });
    }
  }
  /** Save → the states of its lines in this computer's own ledger. */
  async function ownStates() {
    const out = new Map(); for (const l of readLedger((await bytesOf(ledgerFile))?.toString('utf8') ?? '').lines) out.set(keyOf(l), [...(out.get(keyOf(l)) || []), l.state]);
    return out;
  }
  const ownKept = async () => { const d = path.join(cloudSavesDir(base), 'kept'); return (await namesIn(d)).filter((e) => e.name.endsWith(`.${installId}.jsonl`)).map((e) => path.join(d, e.name)); };
  async function dropWaiting(saves) {
    const names = new Set(), nameOfLine = (l) => `${keyOf(l)} ${l.made}`;
    await dropLines(ledgerFile, readLedger, saves, (l) => { names.add(nameOfLine(l)); return false; });
    for (const f of await ownKept()) await dropLines(f, readKept, saves, (k) => !names.has(nameOfLine(k)));
  }
  const lostDir = (server, n) => path.join(dir, server, `.lost-${folderName(n)}`);
  /** What else stands in the record (what it changed, that he deleted a page of it) waits there for the text, see keep(). */
  /** → was it lost? */
  async function asideIfLost({ server, n }) {
    try { await read(server, n); return false; } catch (err) {
      if (!['no-such-save', 'unsent-damaged'].includes(err.code)) throw err;
      const box = saveDir(server, n), isBare = (await namesIn(box)).every((e) => e.name === 'save.json'), at = `.damaged-${n}-${Date.now()}`;
      if (!isBare) { try { await patient(() => rename(path.join(box, 'save.json'), path.join(dir, server, `${at}.json`))); } catch (e) { if (!isMissing(e)) throw e; } }
      try { await patient(() => rename(box, isBare ? path.join(dir, server, at) : lostDir(server, n))); } catch (e) { if (!isMissing(e)) throw e; }
      await syncDir(path.join(dir, server));
      return true;
    }
  }

  async function list() {
    return (await entries()).map((e) => ({
      server: e.server, n: e.n, begun: e.pieces.length > 0, undone: e.undone, save: e.save,
      files: [...e.open.values()].map((p) => ({ path: p.path, sha: p.last })),
    }));
  }

  async function remember(server, n, key, value, isRead = false) {
    if (!isRead) await read(server, n);
    const file = path.join(saveDir(server, n), 'first.json');
    const bytes = await bytesOf(file);
    let pairs = [];   // pairs, not an object: a key may be called `__proto__`
    if (bytes) try { pairs = new Map(JSON.parse(bytes.toString('utf8'))); pairs = [...pairs]; } catch { fail('unsent-damaged', `what was fixed for save ${n} cannot be read`); }
    const there = pairs.find(([k]) => k === key);
    if (there) return there[1];
    if (value !== undefined) await writeThrough(file, JSON.stringify([...pairs, [key, value]]));
    return value;
  }

  // ── Copies ─────────────────────────────────────────────────────────────────

  /** A copy, or null when it is missing or damaged. */
  async function copyOf(sha) { const b = await bytesOf(path.join(copies, sha)); return b && sha256(b) === sha ? b : null; }
  async function keepCopy(bytes, later = null) {
    const sha = sha256(bytes);
    if (await copyOf(sha)) return sha;
    await mkdir(copies, { recursive: true, mode: 0o700 });
    await writeThrough(path.join(copies, sha), bytes, later ?? {});
    return sha;
  }
  /** Copies that no record and no mark names, of whatever knowledge folder. When one cannot be read, all of them stay. */
  async function sweepCopies(except = null) {
    const needed = new Set(); const note = (text) => { for (const sha of text.match(/[0-9a-f]{64}/g) || []) needed.add(sha); };
    for (const e of await namesIn(dir)) if (/^(put-back|beside)\..*\.json$/.test(e.name) && e.name !== except) note(await readFile(path.join(dir, e.name), 'utf8'));
    for (const { server, n } of await folders()) {
      for (const e of await namesIn(saveDir(server, n))) if (e.name.endsWith('.files.jsonl')) note(await readFile(path.join(saveDir(server, n), e.name), 'utf8'));
    }
    for (const e of await namesIn(copies)) if (!needed.has(e.name)) await rm(path.join(copies, e.name), { force: true });
  }

  // ── Making ─────────────────────────────────────────────────────────────────

  let realBase = null;
  /** The path from the knowledge folder on, or null for what is not ours to look after. */
  function relOf(file) {
    const from = (root, f) => { const r = path.relative(root, f); return !r || r.startsWith('..') || path.isAbsolute(r) ? null : r.split(path.sep).join('/'); };
    const f = path.resolve(file);
    let rel = from(path.resolve(base), f);
    if (rel === null) {
      // The same folder under another name (a link): not recognised, a write would go by without its copy.
      let up = f; const rest = [];
      for (;;) { try { up = realpathSync.native(up); break; } catch { const p = path.dirname(up); if (p === up) return null; rest.unshift(path.basename(up)); up = p; } }
      if (!realBase) try { realBase = realpathSync.native(base); } catch { return null; }
      rel = from(realBase, path.join(up, ...rest));
    }
    return rel === null || rel.startsWith('.') ? null : rel;
  }

  class Recorder {
    constructor(file, { pieces, open: open_ }, outer) { this.file = file; this.pieces = pieces; this.open = open_; this.outer = outer; this.failed = null; this.turn = Promise.resolve(); }

    covers(file) { return relOf(file) !== null || (!!this.outer && this.outer.covers(file)); }
    /** An original renamed in here could not be put back by a text. */
    async recordRename() { fail('not-here', 'an original is not renamed while a save is made'); }

    async beforeWrite(file, what) {
      if (this.outer) await this.outer.beforeWrite(file, what);
      const rel = relOf(file);
      if (rel === null) return;
      // One at a time, or two writes would both be the first of a piece.
      const mine = this.turn.then(async () => {
        if (this.failed) throw this.failed;
        try { await this.note(rel, abs(rel), what); } catch (err) { this.failed = err; throw err; }
      });
      this.turn = mine.catch(() => {});
      await mine;
    }

    async note(rel, file, what) {
      const now = await standOf(file);
      // Who asks without a text removes the file (removeWikiFile). Should it stand there afterwards, it is a text nobody noted.
      const next = what?.append ? Buffer.concat([now.bytes || Buffer.alloc(0), what.append]) : what?.content ?? null;
      const p = this.open.get(rel);
      const goesOn = !!p && p.texts.has(now.sha);
      const step = { path: rel, was: now.sha, will: next ? sha256(next) : null, t: nextTime() };
      // In a group only what the file was, or became by the group's own hand, can wait. Any other text, or a file nobody expected:
      // its copy and its line are on the disk before it is written over.
      const known = group?.texts.get(rel), later = known?.has(now.sha) ? group : null;
      if (group && !later) step.base = true;
      if (!goesOn) { step.piece = true; if (now.bytes) { step.time = now.time; await keepCopy(now.bytes, later); } }
      if (isIndex(rel) && next) step.rows = newRows(now.bytes, next);
      const isFirst = !this.pieces.length;
      if (isFirst) step.folder = folderOf(await here());
      const fh = await open(this.file, 'a', 0o600);
      try { await fh.writeFile(`${JSON.stringify(step)}\n`); if (!later) await fh.sync(); } finally { await fh.close(); }
      if (later) { later.files.add(this.file); later.dirs.add(path.dirname(this.file)); } else if (isFirst || group) await syncDir(path.dirname(this.file));   // the file itself is new
      if (group) { pages.add(rel); group.texts.set(rel, (known ?? new Set()).add(now.sha).add(step.will)); }
      const all = piecesOf([step]).pieces[0];
      if (goesOn) { p.texts.add(step.will); p.last = step.will; } else { this.pieces.push(all); this.open.set(rel, all); }
    }
  }

  /** A knowledge folder that is not there (a drive that is not plugged in) would look like one with all files deleted. */
  async function needFolder() {
    let there = false; try { const st = await lstat(await realpath(base), { bigint: true }); there = st.isDirectory() && (!group || !place?.id || place.ino === String(st.ino)); } catch { /* stays false */ }
    if (!there) fail('no-folder', 'the knowledge folder is not there');
  }
  async function start(server, n) {
    await needFolder();
    // In a group only putBack() here can have left the mark: openGroup() came after a look, and nobody else makes saves meanwhile.
    if (group ? isHalfBack : await unfinished()) fail('put-back-unfinished', 'putting back was stopped and has to be finished first');
    return { server, n, save: await read(server, n) };
  }

  const asked = new Set();   // servers for which sent() was told what GitHub has
  async function make(server, n, fn) {
    const { undone, save, cut, pieces, open: open_ } = await entryOf(await start(server, n), null, await here());
    if (undone) fail('undone', `save ${n} was taken back by hand`);
    asked.delete(server);   // from now on it can be sent, and what GitHub said before says nothing about it
    const file = await stepsFile(server, n);
    // A line that was cut goes first: with the next one behind it, it would be a damaged line in the middle.
    if (cut) await writeThrough(file, cut);
    const recorder = new Recorder(file, { pieces, open: open_ }, writeRecorder.getStore() || null);
    let result;
    try { result = await writeRecorder.run(recorder, () => fn(save)); } catch (err) { throw recorder.failed || err; }
    await recorder.turn;
    // Several writers of the app swallow an error (the journal, the day file). The page would then be missing, and nobody knew.
    if (recorder.failed) throw recorder.failed;
    // The file that makes a folder a brain is on the disk before anything else is written into it. Taken by the power with a page
    // of his in the folder, it would leave the name taken, and the brain would be made once more under the next one.
    for (const rel of group ? recorder.open.keys() : []) if (/^[^/]+\/CLAUDE\.md$/.test(rel) && recorder.open.get(rel).start === null) {
      await syncFile(abs(rel)); await syncDir(path.dirname(abs(rel))); await syncDir(base);
    }
    return { result, files: [...recorder.open.keys()] };
  }

  /** This one record alone → { undone }. Throws `unsent-damaged` when anything of it cannot be read; each of them stops every press.
   *  `forList`: only looked at, so the text just read is not read a second time. */
  async function check(server, n, { forList = false } = {}) { const e = await entryOf({ server, n }, await leftOpen(), await here()); await remember(server, n, '', undefined, forList); return e; }

  async function undone(server, n) {
    await read(server, n);
    await writeThrough(path.join(saveDir(server, n), 'undone'), '');
  }

  // ── Putting back: the plan ─────────────────────────────────────────────────

  /**
   * How far a file goes back. From the last piece to the first: while the file is one of the texts of the piece it goes to
   * the piece's `start`. The first that does not fit stops it, with all before it. `rest`: the pieces that stay in it.
   * `held`: pieces that hold a text of his from another file, see plan().
   */
  function wayBack(sha, pieces, goes, { notToNothing = false, held = null } = {}) {
    let at = sha, time = null, i = pieces.length;
    for (; i > 0; i--) {
      const p = pieces[i - 1];
      // Nothing of this piece is in the file: it never was written, or is back already. But no file, and a save that stays:
      // he deleted it, and what stood there before must not come back.
      if (at === p.start && (at !== null || goes.has(keyOf(p)))) continue;
      if (!goes.has(keyOf(p)) || !p.texts.has(at) || held?.has(p) || (notToNothing && p.start === null)) break;
      at = p.start; time = p.time;
    }
    return { at, time, rest: pieces.slice(0, i).reverse() };
  }

  /**
   * What stood in this file before the group a stop left open, when the notes alone do not lead there: one of them is missing,
   * or nobody noted what stands there now. Else null. `isHis`: that text may be his, so a copy of it stays beside the file.
   */
  function oldOf(rel, sha, pieces, { saves, files, isCut, young }) {
    const mine = pieces.filter((p) => young.has(keyOf(p))), before = files.get(rel);
    // Without a power cut no note is missing: a file without one was not touched.
    if (!mine.length && (!before || !isCut || sha === before.sha)) return null;
    const first = mine.findIndex((p) => saves.has(keyOf(p))), all = mine.map((p) => ({ sha: p.start, time: p.time, last: p.last, isSure: p.isBase || !saves.has(keyOf(p)) }));
    if (before) all.splice(first < 0 ? all.length : first, 0, { ...before, last: before.sha, isSure: true });
    // From text to text. Where the next one does not begin with the last and its note is surely there, he wrote in between: only
    // back to that. A note that is not surely there: one before it is missing.
    let base = all[0], at = base.sha, isWhole = true;
    for (const x of all) { if (x.sha !== at) { if (x.isSure) { base = x; isWhole = true; } else isWhole = false; } at = x.last; }
    const isKnown = all.some((x) => x.sha === sha) || mine.some((p) => p.texts.has(sha));
    // After a cut it can also be a text from the middle: not the last one, which is where the way back begins.
    if (isKnown && isWhole && (!isCut || sha === at)) return null;
    return { sha: base.sha, time: base.time, isHis: !isKnown };
  }

  /** The brains of a group that lie under another name now. Without this all its pages would look deleted, and half-made ones would stay under the new name. */
  async function movedBrains(left) {
    const out = new Map(), add = (rel, id) => { if (isFilled(id)) idOf.set(rel.split('/')[0], id); };
    for (const f of left.files.values()) add(f.path, f.brain);
    for (const e of await entries(left)) for (const p of e.pieces) add(p.path, e.save.brain);
    for (const [name, id] of idOf) if (!await isFolder(path.join(base, name))) { const to = await whereIs(id); if (to && to !== name) out.set(name, to); }
    return out;
  }

  /** What happens to one file: `to` it becomes; null: it goes. Every text it can become has its copy when this returns. */
  async function planFor(rel, pieces, goes, o) {
    const now = await look(abs(rel)), old = o.left && now.sha ? oldOf(rel, now.sha, pieces, o.left) : null, before = o.left?.files.get(rel);
    // Its own copy was perhaps not on the disk yet; the group's file was.
    if (before?.text && !(await copyOf(before.sha))) { const b = Buffer.from(before.text, 'base64'); if (sha256(b) === before.sha) await keepCopy(b); }
    // Back to what was forced before the group, over what is missing in between, and from there on as ever. In a brain that has to
    // stay (`notToNothing`) one of its own files is not taken away: it stays as it is.
    if (old && !(o.notToNothing && old.sha === null)) {
      if (old.sha === null || await copyOf(old.sha)) {
        const w = wayBack(old.sha, pieces.filter((p) => !o.left.young.has(keyOf(p))), goes, o), to = w.at === null ? null : await copyOf(w.at);
        if (w.at === null || to) return { from: now.sha, to: w.at, time: w.at === old.sha ? old.time ?? null : w.time, whole: w.rest.length === 0, bytes: to, rest: w.rest, isHis: old.isHis };
      }
    }
    let { at, time, rest } = wayBack(now.sha, pieces, goes, o);
    let bytes = at === now.sha ? now.bytes : at === null ? null : await copyOf(at);
    if (at !== null && !bytes) { at = now.sha; bytes = now.bytes; time = null; rest = [...pieces].reverse(); }   // a damaged copy: as it is now
    if (rest.length && bytes && isIndex(rel)) {
      const less = withoutRows(bytes, rest.filter((p) => goes.has(keyOf(p))));
      if (!less.equals(bytes)) { at = await keepCopy(less); time = null; bytes = less; }
    }
    return { from: now.sha, to: at, time, whole: rest.length === 0, bytes, rest };
  }

  /** `left`: the group a stop left open. Nobody knows what of it is on the disk: all its saves go, also one without a piece. `isSent`: only when a note was lost, see putBack(). */
  async function plan(only, left, isSent = null) {
    const all = await entries(left), isLeft = (x) => !!left?.saves.has(keyOf(x)), filesOf = new Map();
    const begun = all.filter((e) => e.pieces.length || isLeft(e));
    const ledger = new Map();
    for (const l of readLedger((await bytesOf(ledgerFile))?.toString('utf8') ?? '').lines) { ledger.set(keyOf(l), [...(ledger.get(keyOf(l)) || []), l.state]); if (l.state === 'made') filesOf.set(keyOf(l), [...(filesOf.get(keyOf(l)) || []), ...l.files]); }
    const gone = new Map();
    const isGone = async (rel) => { if (!gone.has(rel)) gone.set(rel, (await look(abs(rel))).sha === null); return gone.get(rel); };
    const files = new Map();
    for (const e of begun) for (const p of e.pieces) { if (!files.has(p.path)) files.set(p.path, []); files.get(p.path).push({ ...p, ...nameOf(e) }); }
    for (const pieces of files.values()) pieces.sort((a, b) => a.t - b.t || a.n - b.n);

    /**
     * Did he delete a file after this piece of a finished save? Asked at EVERY later piece, also those of other saves: when two
     * saves wrote the page, his deletion is about both. A text a save left and that is gone when the next one comes, or now:
     * only he can have done that (a save that removes a file notes it itself). A stopped save perhaps never wrote its new file.
     */
    const isDeleted = async (rel, from) => {
      const later = files.get(rel).filter((q) => q.t >= from.t);
      for (const [i, q] of later.entries()) {
        if (q.last === null || (q.start === null && !(ledger.get(keyOf(q)) || []).some((s) => s !== 'waits'))) continue;
        if (later[i + 1] ? later[i + 1].start === null : await isGone(rel)) return true;
      }
      return false;
    };
    /** A file that was there before the group: only he can have taken it away. A new one the power can have taken too; not when something changed in its folder since the start. */
    const byHim = async (rel) => {
      // New by the first note, of a group before this one also; or by the group's own file, for the first note of this one can be lost, and the next save found a page.
      const first = files.get(rel)?.find((p) => left?.young.has(keyOf(p))), was = left?.files.get(rel)?.sha ?? null;
      const before = !first ? was : left?.files.has(rel) && was === null ? null : first.start;
      if (left?.isCut && OF_A_BRAIN.slice(0, 2).includes(rel.split('/').slice(1).join('/')) && before === null) return false;   // the app's own lists: nobody deletes one to say something
      if (!left?.isCut || before !== null) return true;
      if (rel.split('/').length === 2 && !await isGone(rel.split('/')[0])) return false;   // the app's own lock changes that folder's time
      for (let at = path.dirname(abs(rel)); ; at = path.dirname(at)) try { return (await stat(at)).mtimeMs >= bootedAt; } catch (err) { if (!isMissing(err)) throw err; }
    };
    /** Its note may be lost; its line names its files. */
    const isMissed = async (e) => { for (const f of filesOf.get(keyOf(e)) || []) if (isPath(f) && await isGone(f) && await byHim(f)) return true; return false; };
    const goes = new Set(), his = [], newHis = [];
    for (const e of begun) {
      if (only) { if (keyOf(e) === keyOf(only)) goes.add(keyOf(e)); continue; }
      const lines = ledger.get(keyOf(e));
      if (e.undone || e.his || lines?.includes('deleted')) { his.push(nameOf(e)); continue; }
      if (isSent) { if (!await isSent(e)) goes.add(keyOf(e)); continue; }   // a page that is gone: perhaps by the plan that was lost, so it says nothing about him
      let taken = false;
      if (lines) for (const p of e.open.values()) if (p.last !== null && await isDeleted(p.path, p) && (!left?.young.has(keyOf(e)) || await byHim(p.path))) { taken = true; break; }
      if (isLeft(e) && !taken) taken = await isMissed(e);
      if (taken) { his.push(nameOf(e)); newHis.push(nameOf(e)); continue; }
      if (lines && !asked.has(e.server)) fail('ask-github-first', 'sent() has to be told what GitHub has before anything is put back');
      goes.add(keyOf(e));
    }
    // A save that started a brain stays while one that stays wrote in it. An undone save has no page left that would hold the
    // folder: the brain would go with its start, its line `made` stays, and the gate then says for ever "he deleted this brain".
    for (const e of begun) {
      const brain = e.pieces.find((p) => p.start === null && /^[^/]+\/CLAUDE\.md$/.test(p.path))?.path.split('/')[0];
      if (brain && begun.some((o) => !goes.has(keyOf(o)) && o.pieces.some((p) => p.path.startsWith(`${brain}/`)))) goes.delete(keyOf(e));
    }
    // Kept: tomorrow there can be a new page of his under that name, and the save would be made into it.
    for (const { server, n } of newHis) await writeThrough(await hisFile(server, n), '');

    // The brains one of these saves started: it made the CLAUDE.md, or was stopped before that and made only the index.
    const brains = new Set();
    for (const [rel, pieces] of files) {
      const [brain, ...rest] = rel.split('/');
      if (!pieces.some((p) => p.start === null && goes.has(keyOf(p)))) continue;
      if (rest.join('/') === 'CLAUDE.md' || (rest.join('/') === 'wiki/index.md' && await isGone(`${brain}/CLAUDE.md`) && !files.has(`${brain}/CLAUDE.md`))) brains.add(brain);
    }
    // A save can carry a text into another file: what he wrote into current.md stands in previous.md after the next handoff.
    // Such a copy goes only when the text comes back to where it was. Else (he wrote in the new current.md too, so that one
    // stays) the only place where his words still stand would be taken away. One that is held can hold the next: so in rounds.
    const from = new Map();   // piece → the pieces of the same save whose `start` it holds
    const bySave = new Map();
    for (const p of [...files.values()].flat()) bySave.set(keyOf(p), [...(bySave.get(keyOf(p)) || []), p]);
    for (const mine of bySave.values()) for (const p of mine) {
      const carried = mine.filter((q) => q.path !== p.path && q.start !== null && q.start !== p.start && p.texts.has(q.start));
      if (carried.length) from.set(p, carried);
    }
    // Changed with no note left of it.
    if (left?.isCut) for (const [rel, f] of left.files) if (!files.has(rel) && ![f.sha, null, undefined].includes((await look(abs(rel))).sha)) files.set(rel, []);
    const held = new Set(), plans = new Map();
    for (let again = true; again;) {
      again = false;
      for (const [rel, pieces] of files) if (!plans.has(rel) && (!pieces.length || pieces.some((p) => goes.has(keyOf(p))))) plans.set(rel, await planFor(rel, pieces, goes, { held, left }));
      for (const [p, carried] of from) {
        if (held.has(p) || !carried.some((q) => !plans.has(q.path) || plans.get(q.path).rest.includes(q))) continue;
        held.add(p); plans.delete(p.path); again = true;
      }
    }

    const items = [];
    for (const [rel, pieces] of files) {
      if (!plans.has(rel)) continue;
      const { bytes, rest: _, isHis, ...item } = plans.get(rel);
      if (isHis) item.isHis = true;
      const needs = pieces.flatMap((p) => (from.get(p) || []).map((q) => q.path));
      if (needs.length) item.needs = [...new Set(needs)];
      if (item.from === undefined) item.from = 'no file';   // a link or a folder: equal to no text, so it stays
      const [brain, ...rest] = rel.split('/');
      if (brains.has(brain) && OF_A_BRAIN.includes(rest.join('/'))) {
        // What it becomes when the brain has to stay: that is seen only when all else has gone.
        const stay = await planFor(rel, pieces, goes, { notToNothing: true, held, left });
        item.stay = stay.bytes ? await keepCopy(stay.bytes) : null;
      }
      items.push({ path: rel, ...item });
    }
    return { v: 1, folder: folderOf(await here()), saves: begun.filter((e) => goes.has(keyOf(e))).map(nameOf), his, items, brains: [...brains] };
  }

  /** The name the app gives a text it keeps beside a file (sync.js). A name holds 255 bytes: his part is cut, the end never. */
  function keptName(rel) {
    const end = `.kept-${installId.slice(0, 40)}-${new Date().toISOString().replace(/[-:.]/g, '')}`, own = [...path.posix.basename(rel)];
    while (Buffer.byteLength(own.join('') + end) > 250) own.pop();
    return `${path.posix.dirname(rel)}/${own.join('')}${end}`;
  }
  const laidFile = async () => path.join(dir, `laid.${(await here()).key}.json`);
  /** [{ server, n, path, name }]: the texts laid beside a page of a save, for Look. Kept here, for the record of the save goes with the next press. */
  async function laidBeside() { try { const l = JSON.parse((await bytesOf(await laidFile())).toString('utf8')); return l.filter((x) => isObject(x) && isPath(x.path) && isFilled(x.name)); } catch { return []; } }
  const besideFile = async () => path.join(dir, `beside.${(await here()).key}.json`);
  /** [{ path, sha, mode }]: texts that may be his and gave way to the old one. The copy of each is in `copies` until its saves are made again. */
  async function readBeside() {
    const bytes = await bytesOf(await besideFile()); if (bytes === null) return [];
    let list = null; try { list = JSON.parse(bytes.toString('utf8')); } catch { /* stays null */ }
    if (!Array.isArray(list) || !list.every((x) => isObject(x) && isPath(x.path) && isStand(x.sha))) fail('unsent-damaged', 'the list of texts that gave way cannot be read');
    return list;
  }
  /**
   * Is it a line the app itself writes otherwise on another day, or in another order? Only in its own lists. A row is the app's
   * when the page has a row now and its words stand in one of the texts; words he wrote into it do not.
   */
  function isAppLine(rel, line, now, all) {
    if (!isIndex(rel)) return false;
    if (/^(Last updated: |## (Summaries|Entities|Concepts)$|\| Page \| Type \| Summary \|$|[|\-: ]+$)/.test(line)) return true;
    const [, page, words] = /^\| (\[\[[^\]|]+\]\]) \| [^|]* \| (.*) \|$/.exec(line) || [];
    return page !== undefined && now.includes(`| ${page} |`) && all.includes(words);
  }
  /** What else holds the notes of a conversation: a newer one moves them from current.md to previous.md, and each stands in the file of its day. */
  async function notesBeside(rel) {
    const [, place, name] = /^(.+)\/(current|previous)\.md$/.exec(rel) || [];
    if (!name) return [];
    const days = `${place.split('/').slice(0, -2).join('/')}/handoffs`, [scope, machine] = place.split('/').slice(-2);
    const files = (await namesIn(abs(days))).map((e) => e.name).filter((f) => f.endsWith(`_${scope}_${machine}.md`)).map((f) => `${days}/${f}`);
    const out = []; for (const f of [`${place}/current.md`, `${place}/previous.md`, ...files]) out.push((await bytesOf(abs(f)))?.toString('utf8') ?? '');
    return out;
  }
  /**
   * After the saves were made again; not before, or the text of a save that is still to be made would be taken for his. A text
   * with a line that is missing in its file now, and in the saves that are here, is laid beside it; any other has done its work.
   * → those that were laid down, for the person to hear of
   */
  async function settleBeside() {
    const list = await readBeside(), laid = [], stay = [], told = [], tell = (v) => { if (typeof v === 'string') told.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(tell); };
    if (list.length) for (const { server, n } of await folders()) try { tell(JSON.parse((await read(server, n)).body)); } catch { /* it says nothing */ }
    for (const x of list) {
      let rel = x.path; const [brain, ...rest] = rel.split('/');
      if (!await isFolder(path.join(base, brain))) {   // renamed since; or deleted: then it waits until the brain is back
        const to = x.brain ? await whereIs(x.brain) : null; if (!to) { stay.push(x); continue; }
        rel = [to, ...rest].join('/');
      }
      const text = await copyOf(x.sha), now = await bytesOf(abs(rel)); if (!text) fail('unsent-damaged', 'a text that gave way cannot be read');
      const here_ = now?.toString('utf8') ?? '', all = [here_, ...await notesBeside(rel), ...told].join('\n');
      if (now !== null && findLostLines('', text.toString('utf8'), all).every((l) => isAppLine(rel, l.line.trim(), here_, all))) continue;
      const copy = keptName(rel); await mkdir(path.dirname(abs(copy)), { recursive: true });
      await writeThrough(abs(copy), text, { mode: x.mode ?? 0o644 }); laid.push({ path: rel, copy, brain: x.brain });
    }
    await noteLaid(laid);
    if (stay.length !== list.length) { if (stay.length) await writeThrough(await besideFile(), JSON.stringify(stay)); else { await rm(await besideFile(), { force: true }); await syncDir(dir); } }
    return laid;
  }

  /** Each with the newest save of this computer that wrote the page. Only for a word in Look: when it cannot be noted, nothing stops. */
  async function noteLaid(laid) {
    if (laid.length) try {
      const rest = (f) => f.split('/').slice(1).join('/'), { lines } = readLedger((await bytesOf(ledgerFile))?.toString('utf8') ?? '');
      const of = (x) => lines.filter((l) => l.state === 'made' && l.files.some((f) => f === x.path || (l.brain === x.brain && rest(f) === rest(x.path)))).sort((a, b) => a.n - b.n).at(-1);
      const now = laid.flatMap((x) => { const l = /^[^/]+\/wiki\//.test(x.path) && of(x); return l ? [{ server: l.server, n: l.n, path: x.path, name: path.posix.basename(x.copy) }] : []; });
      if (now.length) await writeThrough(await laidFile(), JSON.stringify([...await laidBeside(), ...now].slice(-50)));
    } catch { /* the press has said it */ }
  }

  async function readMark() {
    const bytes = await bytesOf(await markFile());
    if (bytes === null) return null;
    let m = null; try { m = JSON.parse(bytes.toString('utf8')); } catch { /* stays null */ }
    const isName = (x) => isObject(x) && SERVER_RE.test(x.server) && isNumber(x.n);
    const isItem = (i) => isObject(i) && isPath(i.path) && (i.to === undefined || isStand(i.to)) && (i.stay === undefined || isStand(i.stay)) && (i.isHis === undefined || typeof i.isHis === 'boolean') && (i.needs === undefined || Array.isArray(i.needs));
    const parts = { saves: isName, his: isName, items: isItem, brains: (b) => isPath(b) && !b.includes('/') };
    if (!isObject(m) || m.v !== 1 || !Object.entries(parts).every(([k, is]) => Array.isArray(m[k]) && m[k].every(is))) fail('unsent-damaged', 'the mark of an unfinished putting back cannot be read');
    return m;
  }
  /** Also with a group's file that cannot be read: nothing may go on before putBack() was there. */
  const unfinished = async () => (await bytesOf(await markFile())) !== null || readGroup().then(() => false, (err) => { if (err.code !== 'unsent-damaged') throw err; return true; });
  let isHalfBack = false;   // putBack() here began and did not come to its end

  // ── Putting back: carrying it out ──────────────────────────────────────────

  /** The file becomes `to` when it still is `from` (or one of `alsoFrom`). → is it `to` now? Can be asked again and again. `dirs`: folders to sync. */
  async function exchange(rel, from, to, dirs, { time = null, alsoFrom = from } = {}) {
    const file = abs(rel);
    const now = await look(file);
    if (now.sha === undefined) return false;   // a link or a folder
    if (now.sha === to) return true;
    const isOurs = (sha) => sha === from || sha === alsoFrom;
    if (!isOurs(now.sha)) return false;   // he wrote since the plan was made
    if (to === null) {
      try { await patient(() => unlink(file)); } catch (err) { if (!isMissing(err)) throw err; }
      dirs.add(path.dirname(file));
      return true;
    }
    const bytes = await copyOf(to);
    if (!bytes) return false;
    if (now.sha === null) await mkdir(path.dirname(file), { recursive: true });
    return writeThrough(file, bytes, { mode: now.mode ?? 0o644, time, dirs, still: async () => isOurs((await look(file)).sha) });
  }

  /** The empty folders above a file that is gone, but never a brain or one of the folders every brain has. */
  async function removeEmptyAbove(rel, dirs) {
    const parts = rel.split('/').slice(0, -1);
    for (; parts.length > 1 && !OWN_FOLDERS.has(parts.slice(1).join('/')); parts.pop()) {
      try { await rmdir(abs(parts.join('/'))); dirs.add(path.dirname(abs(parts.join('/')))); } catch (err) { if (isMissing(err)) continue; return; }   // not empty: it stays
    }
  }

  /** All that lies in a brain: files (what is no folder), and folders, the inner ones first. */
  async function within(rel) {
    const files = [], dirs = [];
    for (const e of await namesIn(abs(rel))) {
      const p = `${rel}/${e.name}`;
      if (e.isDirectory()) { const w = await within(p); files.push(...w.files); dirs.push(...w.dirs, p); } else files.push(p);
    }
    return { files, dirs };
  }
  /** Nobody's page. Also the half-made lock a stopped save leaves (write-lock's temporary name): it would keep a brain for ever. */
  const isHousekeeping = (rel) => path.basename(rel) === '.DS_Store' || path.basename(rel).startsWith('.write-lock.') || classifyLeftOut(rel) === 'housekeeping';

  /** A brain one of the saves started: it goes whole, or its three files stay for what is left in it. → what stayed, what went */
  async function putBrainBack(brain, items, dirs) {
    const three = OF_A_BRAIN.map((f) => items.find((i) => i.path === `${brain}/${f}`)).filter(Boolean);
    const own = new Set(three.map((i) => i.path));
    const othersIn = async () => (await within(brain)).files.filter((f) => !own.has(f) && !isHousekeeping(f));
    const canGo = async () => {
      if (moved.has(brain) || (await othersIn()).length) return false;   // under a name he gave it: his
      for (const i of three) { const { sha } = await look(abs(i.path)); if (sha !== null && !(i.to === null && sha === i.from)) return false; }
      return true;
    };
    const stayed = [], back = [];
    if (await canGo()) {
      for (const i of three) {
        // Once more before the last one: a page he saved in this moment would lie in a brain nobody shows.
        if (i.path.endsWith('/CLAUDE.md') && (await othersIn()).length) break;
        if (await exchange(i.path, i.from, null, dirs)) back.push(i.path);
      }
    }
    if (back.length === three.length) {
      const { files, dirs: inner } = await within(brain);
      if (files.every(isHousekeeping)) for (const f of files) await rm(abs(f), { force: true });
      for (const d of [...inner, brain]) try { await rmdir(abs(d)); } catch { /* something lies in it: it stays */ }
      dirs.add(base);
      return { stayed, back };
    }
    // It stays. The index and the log may be gone by now, taken away by us: then they come again.
    for (const i of three) { stayed.push(i.path); if (i.stay) await exchange(i.path, i.from, i.stay, dirs, { alsoFrom: null }); }
    return { stayed, back: [] };
  }

  /** The lines of these saves leave one of this computer's own files. Whatever else stands in it stays, byte for byte. `stays(line, at)`: also of these saves, this one does.
   *  `from`: behind this byte an open group wrote. What cannot be read there was torn, and goes. */
  async function dropLines(file, readLines, mine, stays, from = Infinity) {
    const had = await bytesOf(file);
    if (had === null) return;
    const lines = linesOf(had.toString('latin1'));   // one sign per byte: a damaged line stays as damaged as it is
    let at = 0;
    const rest = lines.filter((l) => {
      const start = at; at += l.length;
      const { lines: [o] } = readLines(Buffer.from(l, 'latin1').toString('utf8'));
      if (!o) return start < from;
      return !mine.has(keyOf(o)) || stays(o, start);
    });
    if (rest.length === lines.length) return;
    if (rest.join('') === '') { await patient(() => unlink(file)); await syncDir(path.dirname(file)); } else await writeThrough(file, Buffer.from(rest.join(''), 'latin1'), { mode: 0o644 });
  }

  /** The save from the server that a line of a history speaks of. */
  const savedIn = (text) => { let o = null; try { o = JSON.parse(text).cloud; } catch { /* stays null */ } return { lines: isObject(o) ? [o] : [] }; };

  /** Those whose words come back first, then the files that held them meanwhile. In a circle: as they come, and those stay. */
  function inOrder(items) {
    const out = [], left = new Map(items.map((i) => [i.path, i]));
    while (left.size) {
      const ready = [...left.values()].filter((i) => !(i.needs || []).some((p) => left.has(p)));
      for (const i of ready.length ? ready : [...left.values()]) { out.push(i); left.delete(i.path); }
    }
    return out;
  }

  /** `only`: { server, n }, this one alone: the save just tried, which cannot be made. Nothing was written after it, and GitHub has nothing of it.
   *  Its lines and its kept text stay, also when a restart finishes this: one that waited may be gone from the server already.
   *  `isSent(save)`: is it on GitHub? With it a mark or a group's file that cannot be read is laid aside, and every save that is not on GitHub counts as
   *  not made: a finished line whose page the lost plan took away would let the server drop the only text. Without it that throws. */
  async function putBack({ onLines, only = null, isSent = null } = {}) {
    await needFolder();
    isHalfBack = true;
    const now = folderOf(await here()), name = await markFile();
    // Stopped in a folder that is not this one: nothing can be done about it here, but it must not be forgotten.
    const elsewhere = [...new Set((await knownFolders()).filter((k) => k.isMark && `put-back.${k.key}.json` !== path.basename(name)).map((k) => k.path))];
    let mark = null, isLost = false;
    try { mark = await readMark(); } catch (err) { if (!isSent || err.code !== 'unsent-damaged') throw err; isLost = true; await copyAside(name); }
    const left = only || mark?.only ? null : isSent ? await leftOpen(isLost) : await readGroup();
    if (left?.isLost) await copyAside(await groupFile());
    if (group) await force();   // the plan stands on these copies
    moved = left ? await movedBrains(left) : new Map(mark?.moved || []);
    if (!mark) {
      mark = { ...await plan(only, left, isLost || left?.isLost ? isSent : null), only: !!only, moved: [...moved], ...(isLost || left?.isLost ? { isLost: true } : {}) };
      if (!mark.saves.length && !left) { isHalfBack = false; moved = new Map(); return { saves: [], back: [], stayed: [], his: mark.his, elsewhere }; }
      await writeThrough(name, JSON.stringify(mark));
    } else if (JSON.stringify(mark.folder) !== JSON.stringify(now)) {
      // Before the ledger lines go: after them nothing else might tell that it is this folder.
      mark.folder = now; await writeThrough(name, JSON.stringify(mark));
    }
    const mine = new Set(mark.only ? [] : mark.saves.map(keyOf)), back = [], stayed = [];
    const isBack = new Map(), dirs = new Set();
    for (const { path: rel, from, isHis } of mark.items) if (isHis) {
      const now = await look(abs(rel)), list = await readBeside();
      if (now.sha !== from || list.some((x) => x.path === nowAt(rel) && x.sha === from)) continue;   // back already, or he wrote again: then it stays
      await keepCopy(now.bytes);
      await writeThrough(await besideFile(), JSON.stringify([...list, { path: nowAt(rel), sha: from, mode: now.mode, brain: idOf.get(rel.split('/')[0]) }]));
    }
    const items = inOrder(mark.items.filter((x) => x.stay === undefined)); for (const i of items) isBack.set(i.path, false);
    for (const i of items) {
      const done = (i.needs || []).every((p) => isBack.get(p) !== false) && await exchange(i.path, i.from, i.to, dirs, { time: i.time });
      isBack.set(i.path, done);
      if (done && i.from !== i.to) back.push(i.path);
      if (!done || !i.whole) stayed.push(i.path);
      if (done && i.to === null) await removeEmptyAbove(i.path, dirs);
    }
    for (const b of mark.brains) { const r = await putBrainBack(b, mark.items, dirs); back.push(...r.back); stayed.push(...r.stayed); }
    // After a lost note a line of a handoff in the history can stand without its text: the store would take the handoff for an older one, and it would not be the current one.
    if (mark.isLost) for (const e of await namesIn(base)) if (e.isDirectory() && !e.name.startsWith('.')) for (const f of (await within(`${e.name}/state`)).files) if (f.endsWith('/journal.jsonl')) await dropLines(abs(f), savedIn, mine, () => false);
    // Each folder once, and all before the first line goes: until then the mark can do everything again.
    await Promise.all([...dirs].map(syncDir));

    // A line `waits` was there before the save was tried, and the server may have let the text go: it stays, with its kept lines.
    // Not one the open group wrote: its kept lines may be torn, and the number at the server would stop there for good.
    // One that goes is written down again, whole; so is one that stays because he deleted its page (`page-gone`).
    const own = await ownKept();
    const from = (rel) => (left ? left.was[rel] ?? 0 : Infinity), nameOfLine = (l) => `${keyOf(l)} ${l.made}`, waited = new Set();
    await dropLines(ledgerFile, readLedger, mine, (l, at) => l.state === 'waits' && at < from(path.basename(ledgerFile)) && !!waited.add(nameOfLine(l)), from(path.basename(ledgerFile)));
    for (const f of own) await dropLines(f, readKept, mine, (k) => waited.has(nameOfLine(k)), from(`kept/${path.basename(f)}`));
    if (onLines) await onLines(mark.saves);

    // In a group that goes on, what stands in these files now was forced by nobody.
    if (group) for (const i of mark.items) group.texts.delete(i.path);
    for (const s of mark.saves) await rm(await stepsFile(s.server, s.n), { force: true });
    await Promise.all(mark.saves.map((s) => syncDir(saveDir(s.server, s.n))));
    if (left) {
      // Without this file a torn line is damage again. One he took back keeps what can be read; a lost text the server gives again.
      for (const s of left.saves.values()) { const { cut } = await entryOf(s, left, await here()); if (cut) await writeThrough(await stepsFile(s.server, s.n), cut); }
      const states = await ownStates();   // a `waits` that is still there is older than the group
      for (const s of left.saves.values()) if (!states.get(keyOf(s))?.includes('waits')) await asideIfLost(s);
      // The groups before it stay made, and the press that was to force their pages is gone.
      const { key } = await here(), before = new Set(left.closed.map(keyOf)); for (const f of await folders([])) if (before.has(keyOf(f))) for (const rel of (await entryOf(f, left, { key })).open.keys()) pages.add(rel);
      await forcePages();
      await rm(await groupFile(), { force: true }); await syncDir(dir);
    }
    await sweepCopies(path.basename(name));
    await rm(name, { force: true });
    await syncDir(dir); isHalfBack = false; moved = new Map();
    return { saves: mark.saves, back, stayed, his: mark.his, elsewhere };
  }

  // ── On GitHub ──────────────────────────────────────────────────────────────

  async function sent(server, done) {
    // A list would be taken for "nothing" or, read wrongly, for "all": these texts may stand nowhere else.
    if (!(done instanceof Map || done instanceof Set)) throw new TypeError('cloud-unsent: the numbers that are on GitHub must be a Map or a Set');
    if (await unfinished()) fail('put-back-unfinished', 'putting back was stopped and has to be finished first');
    const there = (await folders()).filter((f) => f.server === server && done.has(f.n));
    // On GitHub: no longer one of the group a stop left open, or its line would go. The file stays, for what is torn behind the lines.
    const left = await readGroup(), isDone = (s) => s.server === server && done.has(s.n), others = left && [...left.saves.values()].filter((s) => !isDone(s));
    // And the old texts are no longer the ones to go back to: what GitHub has stays.
    if (left && (others.length < left.saves.size || left.closed.some(isDone))) await writeThrough(await groupFile(), JSON.stringify({ ...left, saves: others, closed: [], files: [] }));
    for (const { n } of there) {
      const away = path.join(dir, server, `.gone-${randomBytes(6).toString('hex')}`);   // in one step: half a record could not be read
      await patient(() => rename(saveDir(server, n), away));
    }
    // Also what a stop left lying about, here or in keep().
    for (const s of (await namesIn(dir)).filter((e) => e.isDirectory() && SERVER_RE.test(e.name) && e.name !== COPIES)) {
      for (const e of await namesIn(path.join(dir, s.name))) if (/^\.(gone|new)-/.test(e.name)) await rm(path.join(dir, s.name, e.name), { recursive: true, force: true });
      await syncDir(path.join(dir, s.name));
    }
    await sweepCopies();
    asked.add(server);
    return there.length;
  }

  return { keep, list, folders, read, remember, check, make, putBack, unfinished, undone, sent, openGroup, closeGroup, isOpen, tidy, settleBeside, laidBeside };
}
