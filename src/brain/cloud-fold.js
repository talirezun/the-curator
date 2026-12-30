/**
 * src/brain/cloud-fold.js: all saves from the phone that wait on this computer, made one after the other, and each written down.
 *
 * The saves of Claude and ChatGPT lie here whole (cloud-unsent.js). In "Back up now" each becomes pages, a handoff or a plan
 * (cloud-make.js) and gets a line in this computer's ledger (cloud-ledger.js). The backup sends both, and when GitHub holds
 * the ledger, the server deletes its copy of the text.
 *
 * TWO MISTAKES ARE EXPENSIVE, and most lines below are there because of one of them:
 *   - A LINE THAT PROMISES A TEXT THAT STANDS NOWHERE. The server believes it and deletes the last copy. So the line is the
 *     last thing written about a save, after its pages were read again and after what is missing in them was kept.
 *   - A SAVE MADE TWICE, or a brain the owner deleted made again. So every ledger is read first, also the other computers'.
 * In doubt no line is written: the text stays on the server, which costs nothing.
 *
 * BY NUMBER, ONE AFTER THE OTHER. The first save of a brain makes it, the later ones need it. So a save that cannot be made
 * NOW ends the press (`stopped`): passed over, the next one would find no brain and be refused for good. What can NEVER be
 * made is kept whole and written down, and the next one goes on. `stopped` always says why, and `rest` how many it holds up.
 * PUT ASIDE (`left`, the whole text kept, what was written of it put back) is a save that is itself the reason. THE RULE, narrow, for
 * a wrong yes takes a good save out of the row for good: the error came while THIS save was made, and either
 *   - its code says that this name or place in the knowledge folder can never take a file (NO_PLACE), or
 *   - it has no code, so the writer itself broke, and an ordinary save of the same kind, tried right then, does not break it.
 * Everything else is the computer's and stops: a full disk, a missing right, a lock, every code nobody listed here. So does a disk
 * that cannot take the kept text. A `start_project` has no ordinary one to try, and without it the rest of its brain is refused.
 * One that WAITS (its time lies ahead of this computer's clock) is passed over, but when it is the `start_project` of a brain,
 * the later saves of that brain wait behind it: without it they would be refused as "never started", for good.
 *
 * A PAGE HE DELETED BEFORE IT WAS SENT stays deleted. Before anything is made its save is settled: the whole text is kept, and
 * the line that waits for a file that will never be on GitHub is answered (settle). A brain he RENAMED is not deleted: it is
 * known by its id, and its lines are written anew with the paths of today.
 *
 * A SAVE HE TOOK BACK (`undone`, cloud-look.js) goes the same way: whole text kept, its lines answered, never made again. The
 * copies for its Undo (health-undo.js) are taken only at the LAST save of pages a brain gets in a press: Undo is offered for
 * the newest alone, and with a copy each (a quarter of a second) a press of 200 saves took three times as long.
 *
 * WHAT ONLY THE CALLER CAN KEEP, and what breaks without it:
 *   - sent() and putBack() (cloud-unsent.js) finished, and the merge done, before. Otherwise pages are made on top of pages that go
 *     away again, and a save another computer made is made here too: its ledger comes with the merge. And a save
 *     GitHub has already would be settled as deleted when he removes its page later.
 *   - sent() TAKES THE TEXT AWAY, and what has no text here is not settled here. When the page of such a save goes later while an
 *     earlier one still holds the server's number back, nothing in this file answers its line: that is for the caller.
 *   - One press at a time. Two would both find no line for a save.
 *   - The push comes after it, also when it `stopped`: what is written down until then is whole.
 *   - `stopped` is shown, with `why` and `where`. A file nobody can open stops every press at the same save, and only a person
 *     can put that right.
 *   - A save that `waits` keeps its record in `unsent/`, also when GitHub has its line (so its number is not handed to sent()).
 *     That line lets the server delete its copy, and without the record here it can never be made.
 *
 * NOT KNOWN HERE: when the program is killed between a later save and the last look of the press, a line that this later save
 * took out of an earlier one is not noticed. The next press does not look at what has its line already. Not so for a note that a
 * newer one pushes out of its files: that is written down before (letGo).
 *
 * Nothing is printed. Checked by scripts/test-cloud-fold.js.
 */

import path from 'node:path';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { lstat, mkdir, open, readFile, readdir } from 'node:fs/promises';
import { getDomainsDir, getKeepHandoffs } from './config.js';
import { readCloudSettings, tickCloudDomain, unreadableSettings } from './cloud-config.js';
import { cloudKeptPath, cloudLedgerPath, cloudSavesDir, cloudSettingsDir } from './paths.js';
import { keptLines, ledgerLine, readKept, readLedger } from './cloud-ledger.js';
import { allBrains, brainFolders, folderNow, mayMake } from './cloud-home-gate.js';
import { makeSave, placedSave, placeOfNote } from './cloud-make.js';
import { cloudPlaceOf } from './cloud-brain.js';
import { isFromApps } from './brain-label.js';
import { readTaskReports, readTaskReviews } from './spec.js';
import { localDateStamp } from './local-date.js';
import { writeThrough } from './cloud-unsent.js';
import { acquireFileLock } from './write-registry.js';
import { withHealthUndo } from './health-undo.js';
import { cleanLine } from './cloud-save-shape.js';
import { slugSegment, CURRENT_FILENAME, JOURNAL_FILENAME, PLAN_FILE, PREVIOUS_FILENAME, STATE_DIRNAME } from './working-state.js';

const AHEAD_MS = 10 * 60 * 1000;
const NOTE = 'save_working_state', PAGES = 'compile_to_wiki';
const APPS = new Map([['claude', 'Claude'], ['chatgpt', 'ChatGPT']]);
/** What a person reads for the app of a save. A Map: an app can be called `__proto__`. */
export const appName = (app) => APPS.get(app) ?? 'an app';
/** By this the copy for Undo and the save find each other (cloud-look.js). */
export const undoKind = ({ server, n }) => `cloud ${server} ${n}`;
/** The two reasons that pass by themselves. Such a save is tried again at every press. */
const willPass = (l) => l.state === 'waits' && ['clock-ahead', 'brain-waits'].includes(l.why);
/** A name too long, a folder where a file should be, a file where a folder should be, a link: only a person changes that. */
const NO_PLACE = new Set(['ENAMETOOLONG', 'EISDIR', 'ENOTDIR', 'EEXIST', 'ELOOP', 'NOT_A_FILE', 'not-a-file']);
const ORDINARY = new Map([[PAGES, { title: 'A trial', summary_content: 'A trial of The Curator.' }], [NOTE, { headline: 'A trial of The Curator' }], ['save_project_brief', { text: 'A trial of The Curator' }]]);
/** So many saves are written before the disk is asked to have them, see openGroup() in cloud-unsent.js. */
const GROUP = 25;
const PLAN_RE = /^plan ([0-9a-f]{64})$/;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** `trim` takes a byte order mark along: that is no damage. */
const objectOf = (text) => { try { const o = JSON.parse(text.trim()); return isObject(o) ? o : null; } catch { return null; } };
/** Something that ends the press. `where`: a brain, a project or a file, from the knowledge folder on. */
const halt = (why, where) => Object.assign(new Error(`cloud-fold: ${why}`), { code: why, where });
const wholeText = (save) => [{ field: 'body', line: 1, text: save.body }];

/** Not there: null. Anything else that keeps it from being read is thrown: taken for "not there", a save would be made twice. */
async function bytesOf(file) {
  try { return await readFile(file); } catch (err) { if (err.code === 'ENOENT') return null; throw err; }
}

/**
 * The bytes of a file of lines, its last line mended: one without its end gets it when it can be read, and goes when it cannot.
 * With the next line written behind it, both would be one that nobody can read, and that stops the server's number for ever.
 * Bytes, not text: a sign that is damaged further up must not be written back as another one.
 */
function mended(bytes) {
  if (!bytes || !bytes.length || bytes.at(-1) === 10) return bytes || Buffer.alloc(0);
  const start = bytes.lastIndexOf(10) + 1;
  const isWhole = objectOf(bytes.subarray(start).toString('utf8')) !== null;
  return isWhole ? Buffer.concat([bytes, Buffer.from('\n')]) : bytes.subarray(0, start);
}
/**
 * `whole`: the files whose last line has its end. Behind it a line is only put; a stop there can leave half a line, and the next
 * press mends it. Any other file is written whole, mended and renamed into place. `isOne`: these lines are true only together.
 * `isForced`: on the disk when this returns; in a group closeGroup() does that.
 */
async function addTo(file, text, whole, { isOne = false, isForced = true } = {}) {
  if (whole.delete(file) && !isOne) {   // out until it is done: after an error nothing is put behind a half line
    const fh = await open(file, 'a'); try { await fh.writeFile(text); if (isForced) await fh.sync(); } finally { await fh.close(); }
  } else {
    await mkdir(path.dirname(file), { recursive: true });
    await writeThrough(file, Buffer.concat([mended(await bytesOf(file)), Buffer.from(text)]), { mode: 0o644 });
  }
  whole.add(file);
}

/**
 * `server`: whose saves; `by`: this computer's id; `unsent`: openUnsent(); `writePages(args, { day })`: the app's page writer.
 * `until`: when the press must end, in milliseconds. `onBack`: hears [{ server, n }] of a save put aside, before its record of files goes.
 *   { made: [{ n, tool, domain, project, leftOut }]   `leftOut`: how many of its lines the app left out (they are kept)
 *     left, waits: [{ n, why }]                       never; not yet, or the owner decides. Kept whole
 *     dropped                                         how many older notes his setting "only the latest" let go
 *     stopped: null | { n, why, where? }              here it ended. `n` is null when it could not even begin
 *     more                                            the time was up, and more wait
 *     rest }                                          how many saves this press did not come to
 */
export async function makeAll({ server, by, unsent, writePages, summaryFileOf, onBack, until = Infinity, now = Date.now, gate = mayMake, make = makeSave, inGroup = GROUP } = {}) {
  const base = getDomainsDir();
  const ledgerFile = cloudLedgerPath(base, by);
  if (typeof server !== 'string' || !server || !ledgerFile || !unsent || typeof writePages !== 'function') {
    throw new TypeError('cloud-fold: server, by (this computer\'s id), unsent and writePages are needed');
  }
  const out = { made: [], left: [], waits: [], dropped: 0, stopped: null, more: false, rest: 0 };
  const inBase = (file) => path.relative(base, file).split(path.sep).join('/');
  const isOutside = (file) => inBase(file).startsWith('..') || path.isAbsolute(inBase(file));   // the whole path: another drive of Windows
  const stopAt = (n, err) => {
    const where = err.where ?? (typeof err.path === 'string' && !isOutside(err.path) ? inBase(err.path) : undefined);
    return { n, why: err.code || 'failed', ...(where === undefined ? {} : { where }) };
  };

  // ── What the ledgers know. Read once: with 400 saves they would be read 400 times. ──
  const lines = new Map();     // number → its complete lines, of this server
  const whole = new Set();     // the files a line can be put behind, see addTo()
  let isForced = true;         // no group is open
  let brains = null; const read = () => (brains ??= allBrains());   // read once for all saves, see ask()
  const strange = new Set();   // numbers of this server in a line this app does not understand
  const wasMade = new Set();   // brains with a save that was made
  const plans = [];            // the plans that were laid: { brain, server, n, sha }
  let unreadable = false;      // is there a line that cannot be read? Which one, whatStops() of the ledger says
  let lastMade = 0;
  function learn(l) {
    if (l.server === server) lines.set(l.n, [...(lines.get(l.n) || []), l]);
    if (l.state === 'made') wasMade.add(l.brain);
    const plan = PLAN_RE.exec(l.why || '');
    if (plan) plans.push({ brain: l.brain, server: l.server, n: l.n, sha: plan[1] });
  }
  async function readLedgers() {
    // A drive that is not connected looks like a folder without ledgers: everything would be made again, in a new folder.
    await readdir(base).catch(() => { throw halt('no-folder'); });
    const dir = cloudSavesDir(base);
    // Our own files first. A cut line in them would stop the question about a brain below, and nobody else mends it.
    const keptDir = path.join(dir, 'kept');
    const namesIn = async (d) => { try { return (await readdir(d)).sort(); } catch (err) { if (err.code === 'ENOENT') return []; throw err; } };
    for (const file of [ledgerFile, ...(await namesIn(keptDir)).filter((f) => f.endsWith(`.${by}.jsonl`)).map((f) => path.join(keptDir, f))]) {
      const had = await bytesOf(file);
      if (had && mended(had).length !== had.length) await writeThrough(file, mended(had), { mode: 0o644 });
      if (had) whole.add(file);
      // Also the kept lines of a try that never got its line: a second try with the same `made` would be two sets in one.
      if (had && file !== ledgerFile) for (const l of readKept(had.toString('utf8')).lines) lastMade = Math.max(lastMade, Date.parse(l.made) || 0);
    }
    for (const name of (await namesIn(dir)).filter((f) => /\.jsonl$/i.test(f))) {
      const file = path.join(dir, name);
      let text; try { text = (await readFile(file)).toString('utf8'); } catch { throw halt('ledger-unreadable', inBase(file)); }
      const read = readLedger(text);
      read.lines.forEach(learn);
      if (file === ledgerFile) for (const l of read.lines) lastMade = Math.max(lastMade, Date.parse(l.made) || 0);
      if (!read.bad) continue;
      unreadable = true;
      for (const raw of text.split('\n')) { const o = objectOf(raw); if (o && o.server === server && !readLedger(raw).lines.length) strange.add(o.n); }
    }
  }
  /** Was this brain made once? A line that cannot be read may be the one that says so: then no answer, or a brain he deleted comes back. */
  function known(brain) {
    if (wasMade.has(brain)) return true;
    if (unreadable) throw halt('ledger-unreadable');
    return false;
  }

  // ── Writing down ──
  /** A name for one try, each later than the one before, also when the clock was put back: by it a line finds its kept lines. */
  function nextMade() { lastMade = Math.max(now(), lastMade + 1); return new Date(lastMade).toISOString(); }
  const lineOf = (save, o) => ledgerLine({ server, n: save.n, sha: save.sha, at: save.at, app: save.app, brain: save.brain, ...o });
  /**
   * What is not in the pages first, then the line that speaks of it. The other way round a stop leaves a line that lies.
   * `before`: lines that go into the ledger with it, in one writing.
   */
  async function writeDown(save, o, missing, before = '') { await addLines(before + await keepFor(save, o, missing)); }
  /** Keeps what is missing. → the line that speaks of it, for addLines() */
  async function keepFor(save, { state, why = null, files = [] }, missing) {
    // Of several lines the one made last counts, so this one is later than all it has, also than another computer's.
    for (const l of lines.get(save.n) || []) lastMade = Math.max(lastMade, Date.parse(l.made) || 0);
    const made = nextMade();
    // A brain whose name makes no file name was refused by the gate. Its text has to be somewhere all the same.
    if (missing.length) await addTo(cloudKeptPath(base, save.brain, by) || cloudKeptPath(base, 'unknown', by), keptLines({ server, n: save.n, made }, missing), whole, { isForced });
    return lineOf(save, { made, state, files, kept: missing.length, why: why ?? undefined });
  }
  async function addLines(text) {
    await addTo(ledgerFile, text, whole, { isOne: text.indexOf('\n') < text.length - 1, isForced });
    readLedger(text).lines.forEach(learn);
  }

  // ── A page he deleted before it was sent ──
  const places = new Map();    // path → is it there? Many saves name the same log
  /** Only "not there" is gone. What cannot be looked at stops the press: taken for gone, a page that is there would be written off. */
  async function isGone(rel) {
    if (!places.has(rel)) places.set(rel, await lstat(path.join(base, ...rel.split(/[\\/]/))).then(() => false, (err) => { if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return true; throw err; }));
    return places.get(rel);
  }
  const folders = new Map();   // the id of a brain → its folder now; null: none, or two
  /** The files of a line where they stand today, and whether one of them is gone. */
  async function whereNow({ brain, files }) {
    const anyGone = async (list) => { for (const f of list) if (await isGone(f)) return true; return false; };
    if (!await anyGone(files)) return { files, gone: false };
    if (!folders.has(brain)) {
      folders.set(brain, await folderNow(brain, readCloudSettings()?.former).catch((err) => { throw err.why ? halt(err.why, err.where) : err; }));
    }
    const now = folders.get(brain) ? files.map((f) => f.replace(/^[^/\\]+/, folders.get(brain))) : files;
    return { files: now, gone: await anyGone(now), moved: true };
  }
  /**
   * The kept lines of a line, to be written again under a new `made`. One missing: the whole text. Deleted by him: they stay
   * so, but only when all of them had been there. A new line without them would be a proof, and the old one was none.
   */
  async function keptOf(l, save) {
    if (!l.kept) return [];
    const dir = path.join(cloudSavesDir(base), 'kept'), found = new Map(), deleted = [];
    let doubt = false;
    for (const name of (await readdir(dir)).filter((f) => /\.jsonl$/i.test(f))) {
      const read = readKept((await readFile(path.join(dir, name))).toString('utf8'));
      doubt ||= read.bad > 0;
      for (const k of read.lines) {
        if (k.server !== server || k.n !== l.n) continue;
        deleted.push(...(k.sets || []).filter((x) => x.made === l.made));
        if (k.made === l.made) found.set(JSON.stringify([k.field, k.line]), k);
      }
    }
    if (deleted.length && !doubt && deleted.every((x) => x.of === l.kept && x.there === x.of)) return [];
    return found.size === l.kept ? [...found.values()] : wholeText(save);
  }
  /**
   * No backup will ever bring that file to GitHub, and the server would keep this save and every later one for good. So the
   * whole text is kept, each line the save has is answered (`deleted`, by its `made`, whoever wrote it), and a new one says
   * `left`. In one writing: with the answers alone the server could let a text go that nothing speaks of any more. The page
   * stays deleted: that is his will. Without the text here nothing is written, for it could not be kept.
   * When only the folder of the brain has another name now, the new line says the same as the old one, with the new paths.
   */
  async function settle({ n, save, undone }) {
    const had = lines.get(n) || [];
    const open = had.filter((l) => l.state !== 'deleted' && !had.some((d) => d.state === 'deleted' && d.made === l.made));
    // Two texts under one number: nobody knows which one the server has, and an answer would not say it either.
    if (strange.has(n) || had.some((l) => l.sha !== save.sha)) return;
    // Taken back, and not written down yet. Also without any line (a stop before it): nobody makes it any more, and without a line
    // the server would keep it and every later one for ever.
    const isTaken = undone && (!had.length || open.some((l) => l.why !== 'undone'));
    if (!open.length && !isTaken) return;
    const now = []; for (const l of open) now.push(await whereNow(l));
    const answer = (l) => lineOf(save, { made: l.made, state: 'deleted' });
    if (!isTaken && !now.some((x) => x.gone)) {
      // All in one writing and in their order: a stop between them would leave an older word (`made`) as the last one.
      let text = '';
      for (const [i, l] of [...open.entries()].sort(([, a], [, b]) => (a.made < b.made ? -1 : 1))) if (now[i].moved) text += answer(l) + await keepFor(save, { state: l.state, why: l.why, files: now[i].files }, await keptOf(l, save));
      if (text) await addLines(text);
      return;
    }
    // A plan that is gone from its place was read by him. The next plan is still told by this `why` what was laid here.
    const plan = open.find((l) => PLAN_RE.test(l.why || '')), why = isTaken ? 'undone' : 'page-gone';
    await writeDown(save, { state: 'left', why: plan ? plan.why : why }, wholeText(save), open.map(answer).join(''));
    if (!plan) out.left.push({ n, why });
  }

  /** The settings as they are now. Read again when one of their files or a folder beside them is another than at the last look: a brain he closes is closed for the next save. */
  let seen = null;
  function settingsNow() {
    const dir = cloudSettingsDir(base), stands = (p) => { const s = statSync(p, { bigint: true, throwIfNoEntry: false }); return s && `${s.ino} ${s.size} ${s.mtimeNs} ${s.ctimeNs}`; };
    let as = null; try { as = [stands(base), ...readdirSync(dir).map((f) => `${f} ${stands(path.join(dir, f))}`)].join('\n'); } catch { /* read it */ }
    if (seen && as !== null && seen.as === as) return seen.settings;
    // Before any answer: a yes from the older ones would write into a brain he closed on that computer.
    const damaged = unreadableSettings();
    if (damaged) throw halt('settings-unreadable', inBase(damaged));
    seen = { as, settings: readCloudSettings() };
    return seen.settings;
  }
  /** The gate, with the ticks as they are now: the save before may have added one. */
  async function ask(save) {
    const wasSeen = seen, settings = settingsNow();
    if (!settings || (!settings.on && settings.worker !== server)) throw halt('not-set-up');
    if (!settings.on || settings.worker !== server) return { ok: false, state: 'left', why: 'not-set-up' };
    const had = brains, r = await gate({ ...save, tasks: objectOf(save.body)?.tasks }, { server, ticked: settings.domains, known, read });
    // Only a yes to a brain that is still there holds with an earlier reading: a no is for ever. And `fresh` will make one.
    if (r.ok && !r.fresh && existsSync(path.join(base, r.domain, 'CLAUDE.md'))) return r;
    if (had || r.fresh) brains = null;
    const isOld = !r.ok && wasSeen !== null && wasSeen === seen;
    if (had || isOld) seen = null;
    return had || isOld ? ask(save) : r;
  }
  /** The folder of a note, from the knowledge folder on. Null: it can have none. */
  const noteDir = ({ scope, tool }, { domain, project }, parts = [slugSegment(scope), cloudPlaceOf(server)]) => (tool === NOTE && parts.every(Boolean) ? [domain, STATE_DIRNAME, ...(project === domain ? [] : [project]), ...parts].join('/') : null);
  /**
   * On "only the latest" the note before this one stands in current.md and nowhere else. The store takes a file it cannot open
   * for one that is not there and writes over it. So it is opened here first.
   */
  async function currentOpens(save, { domain, project }) {
    const dir = noteDir(save, { domain, project });
    if (getKeepHandoffs() !== false || !dir) return;
    try { await bytesOf(path.join(base, dir, CURRENT_FILENAME)); } catch { throw halt('handoff-unreadable', `${dir}/${CURRENT_FILENAME}`); }
  }
  /**
   * current.md and previous.md have room for two notes, and this one pushes the older one out. On "only the latest" its text may
   * go (the owner's decision), but never in silence: its headline has to stand in the history, and its line then says
   * `by-setting`. Without the headline, or without that setting, the text is kept. All this BEFORE the note is written: after
   * it, a stop would leave a line `made` about a text that stands nowhere.
   */
  async function letGo(save, { domain, project }) {
    const dir = noteDir(save, { domain, project });
    if (!dir) return;
    const last = [...lines.values()].map((had) => had.reduce((a, b) => (b.made >= a.made ? b : a)));
    // By the path behind the folder of the brain: he may have renamed that since.
    const isIn = (l, name) => l.files.some((f) => f.replace(/^[^/]+/, domain) === `${dir}/${name}`);
    const others = last.filter((l) => l.n !== save.n && l.brain === save.brain);
    const notes = others.filter((l) => l.state === 'made' && isIn(l, CURRENT_FILENAME));
    const letDrop = others.filter((l) => l.state === 'by-setting' && isIn(l, JOURNAL_FILENAME));
    const isNewer = (a, b) => (Date.parse(a.at) - Date.parse(b.at) || a.n - b.n) > 0;
    const read = async (name) => { try { return (await bytesOf(path.join(base, dir, name)))?.toString('utf8'); } catch { throw halt('handoff-unreadable', `${dir}/${name}`); } };
    if (!notes.length && !letDrop.length) return;
    const told = ((await read(JOURNAL_FILENAME)) || '').split('\n').map(objectOf).filter((o) => o?.cloud?.server === server).map((o) => ({ n: o.cloud.n, at: o.at, headline: o.headline, isReport: readTaskReports(o.tasks).length + readTaskReviews(o.tasks).length > 0 }));
    // An idea that v4.25.0 laid under this name: his setting is about handoffs, and he has neither given nor deleted it.
    const mayGo = await isFromApps(domain) ? () => true : (n) => told.some((o) => o.n === n && o.isReport);
    if ([...notes, ...told].some((l) => l.n !== save.n && isNewer(l, save))) return;   // an older one: it takes nobody's place
    // Let go for a note that was then not written: it still stands there. If he keeps all of them by now, so is this one.
    if (getKeepHandoffs() !== false) notes.push(...letDrop.filter((l) => told.filter((o) => isNewer(o, l)).length < 2));
    // Also by one that went into a day file, while he kept all of them: it took its place in current.md too.
    for (const l of notes.filter((x) => [...notes, ...told].some((y) => y.n !== save.n && isNewer(y, x)))) {
      const isTold = told.some((o) => o.n === l.n && typeof o.headline === 'string' && o.headline.trim());
      if (isTold && getKeepHandoffs() === false && mayGo(l.n)) {
        await writeDown(l, { state: 'by-setting', why: 'latest-only', files: [`${dir}/${JOURNAL_FILENAME}`] }, []);
        out.dropped++; out.made = out.made.filter((m) => m.n !== l.n);
      } else {
        // Its record is gone when GitHub has it: then both files as they are, one of them is this note.
        const mine = all.find((e) => e.n === l.n);
        const texts = mine ? wholeText(mine.save) : [[CURRENT_FILENAME, await read(CURRENT_FILENAME)], [PREVIOUS_FILENAME, await read(PREVIOUS_FILENAME)]].filter(([, t]) => t).map(([field, text]) => ({ field, line: 1, text }));
        if (texts.length) await writeDown(l, { state: 'made' }, texts);
      }
      toLook = toLook.filter((x) => x.save.n !== l.n);
    }
  }
  async function makeOne({ save, files, later }, where) {
    // Fixed when it came (or, by an older app, at the first try): in another time zone the same note would go into a second file.
    const day = save.day ?? await unsent.remember(server, save.n, 'day', localDateStamp(new Date(save.at)));
    const mine = plans.filter((p) => p.brain === save.brain).map(({ brain, ...p }) => p);   // eslint-disable-line no-unused-vars
    const run = (s) => unsent.make(server, save.n, () => make(s, where, { server, day, files, later, plans: mine, tick: async (domain) => { tickCloudDomain(domain); }, writePages }));
    // Put back in here, before the copies for Undo are closed: they then hold nothing, and no Undo is offered for it.
    const write = async () => {
      try {
        const r = await run(save);
        if (r.result.state !== 'stop' || !NO_PLACE.has(r.result.cause)) return r;
        throw Object.assign(halt(r.result.cause), { path: path.join(base, noteDir(save, where) || where.domain) });   // the maker does not say which
      } catch (err) {
        const root = err.cause ?? err, ordinary = !err.code && root === err && !/\bE[A-Z]{3,}: /.test(err.message) && ORDINARY.get(save.tool);
        // A path outside the knowledge folder is a place of the app's own (its records, the copies for Undo): broken for every save.
        // EEXIST and ENOTDIR are looked at once more: does a file, or a link, really stand there where a folder should be?
        const isBarred = async (p) => !!p && p !== base && (await lstat(p).then((s) => !s.isDirectory(), () => false) || isBarred(path.dirname(p)));
        if (!ordinary && !(NO_PLACE.has(root.code) && !(root.path && isOutside(root.path)) && (!['EEXIST', 'ENOTDIR'].includes(root.code) || await isBarred(root.path)))) throw err;
        const putBack = () => unsent.putBack({ only: { server, n: save.n }, onLines: onBack });
        await putBack();
        const isOwn = !ordinary || await run({ ...save, body: JSON.stringify(ordinary) }).then((r) => r.result.ok, () => false).finally(putBack);
        if (!isOwn) throw err;
        return { result: { ok: false, state: 'left', why: 'refused' } };
      }
    };
    if (save.tool !== PAGES || later.length) return (await write()).result;
    // AROUND unsent.make, never inside it: the recorder of the inner one is the only one asked. The other way round cloud-unsent.js
    // would not know these writes, and what gave way to something new on GitHub could not be put back.
    const title = `${appName(save.app)}: ${cleanLine(String(objectOf(save.body)?.title ?? '').replace(/\p{Cf}/gu, ''), 200) || 'pages'}`;
    return (await withHealthUndo(where.domain, { kind: undoKind({ server, n: save.n }), title }, write)).result;
  }
  /**
   * The files these saves will most likely change: what stands in them is forced to the disk once, before the first of them, see
   * openGroup(). One that is missing here costs forced writes of its own, never a text. So nothing here throws.
   */
  let guess = null;   // of its own: ask() goes by what IT has read
  async function expected(saves) {
    const out = new Map(), former = saves.some((s) => s.brain.startsWith('home:')) ? readCloudSettings()?.former ?? {} : {}, one = async (save) => {
      const names = save.brain.startsWith('home:') ? [former[save.brain.slice(5)] ?? save.brain.slice(5)] : await brainFolders(save.brain, () => brains ?? (guess ??= allBrains()));
      if (names.length !== 1) return;   // not there yet
      const domain = names[0], args = objectOf(save.body), day = save.day ?? localDateStamp(new Date(save.at));
      if (save.tool === NOTE) {
        const at = placeOfNote(await placedSave(save, { domain }), { domain, project: save.brain.startsWith('home:') ? save.project : domain }, { server, day });
        if (at) for (const f of [at.dayFile, ...[CURRENT_FILENAME, PREVIOUS_FILENAME, JOURNAL_FILENAME].map((x) => at.dir + x)]) out.set(f, save.brain);
      } else if (save.tool === PAGES) {
        const files = ['index.md', 'log.md', ...[args?.additional_pages].flat().map((p) => p?.path).filter((p) => typeof p === 'string')];
        if (summaryFileOf) files.push(await summaryFileOf(domain, args, day));
        for (const f of files) out.set(`${domain}/wiki/${f}`, save.brain);
      } else out.set(`${domain}/${STATE_DIRNAME}/${PLAN_FILE}`, save.brain);
    };
    for (const save of saves) await one(save).catch(() => {});
    return out;
  }
  /** → the maker's answer, or the gate's no. */
  async function tryOne(entry) {
    const { save } = entry;
    const where = await ask(save);
    if (!where.ok || save.tool !== NOTE) return where.ok ? makeOne(entry, where) : where;   // the other writers take the lock themselves
    // A note: from the gate to the end nobody may change the project (Backup, or a press that makes a Team project of it).
    const folder = path.join(base, where.domain);
    // The lock makes the folder it lies in: a brain deleted in this moment would come back as an empty one.
    if (await lstat(folder).then(() => false, (err) => { if (err.code === 'ENOENT') return true; throw err; })) throw halt('brain-gone', where.domain);
    const release = await acquireFileLock(folder, { op: 'cloud-note' });
    if (!release) throw halt('locked');
    try {
      const again = await ask(save);
      if (!again.ok) return again;
      if (again.domain !== where.domain) throw halt('brain-moved', again.domain);   // the lock is on the other one
      const placed = await placedSave(save, again);   // an idea has a place of its own
      await currentOpens(placed, again);
      if (objectOf(save.body)) await letGo(placed, again);   // one nobody can read is not written, and pushes nobody out
      const r = await makeOne({ ...entry, save: placed }, again);
      // The maker does not say where. Without it nobody can find the file that holds up all the others.
      return r.state === 'stop' && r.why !== 'locked' ? { ...r, where: r.where ?? `${again.domain}/${again.project}` } : r;
    } finally { await release(); }
  }

  // ── The press ──
  let all = [], todo, looked = null;
  let toLook = [];   // what was made in this press, and what of it is kept
  try {
    if (await unsent.unfinished() || await unsent.isOpen()) throw halt('put-back-unfinished');   // its pages are away and its lines still here: that looks like a page he deleted
    all = (await unsent.list()).filter((e) => e.server === server).sort((a, b) => a.n - b.n);   // never by time: a clock can be put back
    await readLedgers();
    const isOther = (e) => (lines.get(e.n) || []).some((l) => l.sha !== e.save.sha);
    // A save whose brain he deleted waits for him. His answer is the tick on that very brain, there again: not the folder alone,
    // or the save would be written off as `closed`. Asked once for each brain; until then nothing is said or written again.
    const back = new Set(), lost = (l) => l.state === 'waits' && l.why === 'brain-gone', ticked = readCloudSettings()?.names ?? {};
    for (const id of new Set(all.filter((e) => lines.get(e.n)?.some(lost)).map((e) => e.save.brain))) if (Object.hasOwn(ticked, id) && (await brainFolders(id).catch(() => [])).length === 1) back.add(id);
    todo = all.filter((e) => !e.undone && !isOther(e) && (lines.get(e.n) || []).every((l) => willPass(l) || (lost(l) && back.has(l.brain))));
    for (const e of all) if (!e.undone && isOther(e)) out.waits.push({ n: e.n, why: 'two-texts' });
    for (const e of all) { looked = e.n; await settle(e); }
  } catch (err) { out.stopped = stopAt(looked, err); out.rest = todo ? todo.length : 0; return out; }

  const behind = new Set();   // the brains whose `start_project` waits
  /** Kept whole and written down, once; tried again at the next press. */
  async function waitFor(save, why) {
    if (!lines.has(save.n)) await writeDown(save, { state: 'waits', why }, wholeText(save));
    out.waits.push({ n: save.n, why });
    if (save.tool === 'start_project') behind.add(save.brain);
  }
  /** Did another computer write down that a save of this brain waits? Its record is not here. */
  const isWaitedFor = (save) => [...lines.values()].flat().some((l) => l.brain === save.brain && l.n < save.n && willPass(l));
  let at = 0;
  for (; at < todo.length; at++) {
    const { save, files } = todo[at];
    const { n } = save;
    if (now() >= until) { out.more = true; break; }
    try {
      await new Promise(setImmediate);   // the app answers its pages between two saves
      if (at % inGroup === 0) { await unsent.closeGroup({ isLast: false }); isForced = true; const saves = todo.slice(at, at + inGroup).map((e) => e.save); await unsent.openGroup(server, saves, await expected(saves)); isForced = false; }
      // A line of a newer app names it. It was made there, most likely: nothing is made, and nothing written, until this app is newer too.
      if (strange.has(n)) { out.waits.push({ n, why: 'line-not-understood' }); if (save.tool === 'start_project') behind.add(save.brain); continue; }
      if (behind.has(save.brain)) { await waitFor(save, 'brain-waits'); continue; }
      const time = Date.parse(save.at);
      if (!(time <= now() + AHEAD_MS)) { await waitFor(save, 'clock-ahead'); continue; }   // also no time at all
      const isSameRow = (s) => ['tool', 'brain', 'project', 'scope'].every((k) => s[k] === save[k]);
      const later = todo.slice(at + 1).filter((e) => isSameRow(e.save)).map((e) => e.n);
      const r = await tryOne({ save, files, later });
      if (!r.ok) {
        if (r.why === 'never-started' && isWaitedFor(save)) { await waitFor(save, 'brain-waits'); continue; }
        if (r.state !== 'left' && r.state !== 'waits') throw halt(r.why, r.where);
        await writeDown(save, r, wholeText(save));
        out[r.state].push({ n, why: r.why });
        continue;
      }
      const missing = r.whole ? wholeText(save) : await r.look();
      await writeDown(save, r, missing);
      if (r.state === 'by-setting') { out.dropped++; continue; }
      out.made.push({ n, tool: save.tool, domain: r.domain, project: r.project, leftOut: r.whole ? 0 : missing.length });
      if (!r.whole) toLook.push({ save, r, kept: missing, said: out.made.at(-1) });
    } catch (err) { out.stopped = stopAt(n, err); at++; break; }   // nothing is written about this save
  }
  out.rest = todo.length - at;

  // Once more at everything, also after a stop: a later save may have taken a line out of a page of an earlier one.
  const placeOf = (x) => JSON.stringify([x.field, x.line, x.text]);
  for (const { save, r, kept, said } of toLook) {
    let failed = null;
    try {
      // Its line stands already, and the server will believe it. So when nobody can look, the whole text is kept.
      const missing = await r.look().catch((err) => { failed = err; return wholeText(save); });
      const had = new Set(kept.map(placeOf));
      if (missing.every((x) => had.has(placeOf(x)))) continue;
      await writeDown(save, r, missing);
      if (!failed) said.leftOut = missing.length;
      if (failed) out.stopped ??= stopAt(save.n, failed);
    } catch (err) { out.stopped = stopAt(save.n, failed || err); }   // before any other stop: here a text may be lost
  }
  // Whatever ended the loops above: they let nothing through. Nobody sends a line before this.
  try {
    await unsent.closeGroup();
  } catch (err) { out.stopped ??= stopAt(null, err); }
  return out;
}
