/**
 * src/brain/cloud-ledger.js: what became of each save of a server, and up to which number the server may let go.
 *
 * THE RULE FOR `through`: it is the highest number for which every save from 1 up to it is proven to stand on GitHub.
 *
 * WHICH SIDE TO ERR ON: the low one. The server deletes every save up to `through`. A number that is too high loses a
 * person's text for good; one that is too low keeps it on the server a day longer. So silence and doubt prove nothing.
 *
 * ONE PRINCIPLE: a save is proven when nothing speaks against it, in any line about it, in any ledger. All that can speak
 * against it is collected in one place (`judge`), and `whatStops` tells the same reasons, with file and line.
 *
 * HOW DOUBT IS HANDLED HERE: it is never interpreted. What cannot be read is not taken apart to guess which save it was
 * about, and no good line excuses a bad one. Two earlier versions tried ("this cut line does no harm, because ..."), and
 * each such rule let some text go that was nowhere else. Now:
 *   - a list that is missing, has a hole or holds something strange: nothing is proven;
 *   - a line in a ledger that cannot be read could be about any save: nothing is proven until it is mended (see below);
 *   - a line that can be read and is not understood (a newer form, an unknown state, a damaged field) stops the save it
 *     names, and everything when it names no save;
 *   - every line carries a mark of its own content. A damage can leave a line readable, with some signs less in the very
 *     text it is there to keep: then the mark is wrong, and the line counts as not understood;
 *   - a line in a kept file that is not understood: no save with left-out lines is proven;
 *   - every line of a save has to stand by itself, with all its files and all its left-out lines;
 *   - a line that names no place for the text (no file, nothing left out) proves nothing, whatever its state is. Only
 *     the owner's own press, `deleted`, lets a text go that stands nowhere.
 *
 * ONLY THE CALLER CAN KNOW THIS. This file cannot see it, and each point missed can delete a person's text for good:
 *   1. `ledgers` (of ALL computers), `kept` and `onGitHub` (the paths of all files) come from ONE commit of `main` on
 *      GitHub, never from this disk. Paths begin in the knowledge folder: `acme/wiki/a.md`, in `notSent` too.
 *   2. A page that is on GitHub from before, or from another computer, and whose new text a backup held back, is in `onGitHub` all the same,
 *      with its old text. `notSent` names those of THIS computer. Another computer's are not seen here: a computer that
 *      holds back a file its ledger names, or its kept file, has to hold back that ledger too.
 *   3. A server that starts again at 1 needs a new name. Under the old one the old lines prove its first saves.
 *   4. `settled` is what the SERVER has let go already, as it said itself, never a number we only remember. Beside it stands
 *      one other (cloud-manifest.js, provenIn): the number of the last list on GitHub. What was told to the server was proven
 *      when it was told, and a page he renames or deletes later is his own doing; without it the number would fall, and as
 *      the server's own number only rises, no later save would leave it. Its bounds: a list just fetched from GitHub, whole,
 *      of the same server; the ledgers handed in hold a line for that number with that very `sha`; and the commit it was
 *      proven on is still in `main`. A copy on this computer is not enough: it may be of a list the server never had.
 *   5. Write in this order: the pages, the kept lines, the line in the ledger; each file whole and then renamed into
 *      place, so that no line is ever cut off. If the last line has no line end all the same, see below.
 *   6. `made` names one try to make a save, each try its own, on every computer. keptLines gets the same `made` as the line
 *      in the ledger; that is how a line of the ledger finds its kept lines, and no other try can stand in for them.
 *   7. The owner's press is a line `deleted` for each line it answers, with the `made` of that line. In another
 *      computer's ledger it ends only the line with that `made`.
 *   8. A path stands for a text: that the page is on GitHub is seen here, not what is in it. A page that was removed at
 *      home and then written again by another save looks whole. Only the piece that writes knows the text (C3, C6).
 *   9. A save without one line of text cannot be written down as `left` or `waits`, there is nothing to keep of it. Whether
 *      there can be one is for the caller to say.
 *
 * WHO MENDS A LINE THAT CANNOT BE READ, so that waiting does not become waiting for ever:
 *   a. The computer that owns the file (one writer per file), before it adds anything and before its next backup: a last
 *      line without a line end is taken off when it cannot be read, and gets its line end when it can. Its save is then
 *      made again, or a line in another ledger is there for it. The kept file is mended BEFORE a version that deletes
 *      kept texts does so: that leaves a line `unread` for what it could not read, and only a person can say that nothing was lost by it (as in b).
 *   b. A computer that is gone for good cannot do that. OPEN, for the piece that calls (C6, C9): `whatStops` says which
 *      file and which line it is; the app shows it, and a person decides. Nothing here skips a line by itself.
 *   c. DECIDED by the owner (2026-12-25): "Latest only" may drop older handoffs. Such a line, `by-setting`, names the scope's
 *      `journal.jsonl` as its file: the save counts when the history with its headline is on GitHub. A line `by-setting`
 *      without a file still proves nothing and holds the number back.
 *
 *   the ledger  one line per save, in one file per computer: which text it was (`sha`), how it ended, which files hold it
 *   `kept`      the lines of a text that the app's writers left out; after the owner deleted them only how many there were
 *
 * Pure: texts in, texts out. No clock, no file, no output. Reading never throws; making a line from something that is not
 * complete always throws. Checked by scripts/test-cloud-ledger.js.
 */

const FORM = 1;
const STATES = new Set(['made', 'left', 'waits', 'by-setting', 'deleted']);
const SHA = /^[0-9a-f]{64}$/;
/** Where the ledgers and, in `kept/`, the kept files lie (paths.js, cloudSavesDir). */
const SAVES_FOLDER = '.curator/cloud-saves';
const LEDGER_FILE = /^\.curator\/cloud-saves\/[^/]+\.jsonl$/i;
const KEPT_FILE = /^\.curator\/cloud-saves\/kept\/[^/]+\.jsonl$/i;

const isText = (v) => typeof v === 'string';
const isFilled = (v) => isText(v) && v.trim() !== '';
const isWhole = (v, from) => Number.isSafeInteger(v) && v >= from;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const absent = (v) => v === undefined || v === null;
const optionalText = (v) => absent(v) || isText(v);
/** Array.from, because a hole in a list is a value that is missing, and `every` steps over it. */
const allAre = (list, test) => Array.isArray(list) && Array.from(list, (v) => test(v)).every(Boolean);
const asLine = (o) => `${JSON.stringify(o)}\n`;

const slashes = (p) => p.replace(/\\/g, '/');
/** One spelling for what was held back. Two paths taken for one stop a save too early, never too late. */
const pathKey = (p) => slashes(p).split('/').map((s) => s.trim()).filter((s) => s && s !== '.').join('/').normalize('NFC').toLowerCase();
/** A path from the knowledge folder on: not absolute, no drive, no address, not in git's quotes, no pattern, and no way out of it. */
const isPlainPath = (p) => isFilled(p) && !/^\s*(?:[/\\"~]|[a-z][a-z0-9+.-]*:)|\*/i.test(p) && pathKey(p) !== '' && !pathKey(p).split('/').includes('..');

// ── The mark ─────────────────────────────────────────────────────────────────

/**
 * A mark computed from a text: the same text, the same mark. It shows a damage and tells two tries apart; it is no protection
 * against somebody who wants two texts to look the same, those who write these files are the owner's own computers.
 */
function markOf(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [a, b].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
/** What of a line its `mark` is computed from. Fields that are not here (a newer app adds one) do no harm. */
const MARKED = {
  ledger: ['v', 'server', 'n', 'sha', 'at', 'made', 'app', 'brain', 'state', 'files', 'kept', 'why'],
  kept: ['v', 'server', 'n', 'made', 'set', 'of', 'field', 'line', 'text'],
  gone: ['v', 'server', 'n', 'gone', 'at', 'sets'],
};
const ownMark = (o, kind) => markOf(JSON.stringify(MARKED[kind].map((k) => o[k] ?? null)));
const isUnharmed = (o, kind) => o.mark === ownMark(o, kind);
const markedLine = (o, kind) => asLine({ ...o, mark: ownMark(o, kind) });

// ── What a complete line is ──────────────────────────────────────────────────

/** The first thing that is wrong with a line of the ledger, or null. The same test for writing and for reading. */
function wrongInLedger(o) {
  if (!isWhole(o.n, 1)) return 'n';
  if (!isText(o.sha) || !SHA.test(o.sha)) return 'sha';
  for (const k of ['server', 'at', 'made', 'brain']) if (!isFilled(o[k])) return k;
  if (!isText(o.state) || !STATES.has(o.state)) return 'state';
  if (!isWhole(o.kept, 0)) return 'kept';
  if (!allAre(o.files, isPlainPath)) return 'files';
  // It became no page, so its whole text has to stand in the kept file.
  if ((o.state === 'waits' || o.state === 'left') && o.kept === 0) return 'kept';
  for (const k of ['app', 'why']) if (!optionalText(o[k])) return k;
  return null;
}
const isLedgerLine = (o) => o.v === FORM && wrongInLedger(o) === null && isUnharmed(o, 'ledger');
const isSave = (o) => isFilled(o.server) && isWhole(o.n, 1);
/** Which set of kept lines: its mark, of how many lines it is, and the `made` of its line in the ledger. */
const isSet = (s) => isObject(s) && isFilled(s.set) && isWhole(s.of, 1) && isFilled(s.made);
const isKeptText = (o) => isSave(o) && isSet(o) && isFilled(o.field) && isWhole(o.line, 1) && isText(o.text);
const isGone = (o) => isSave(o) && !Object.hasOwn(o, 'text') && isWhole(o.gone, 1) && isFilled(o.at)
  && allAre(o.sets, (s) => isSet(s) && isWhole(s.there, 1));
const isKeptLine = (o) => o.v === FORM && ((isKeptText(o) && isUnharmed(o, 'kept')) || (isGone(o) && isUnharmed(o, 'gone')));

// ── Reading ──────────────────────────────────────────────────────────────────

/** Every line that is not empty: { o, at }, `o` null where it is no object (cut off, two in one, not ours), `at` from 1. */
function objectsOf(text) {
  if (!isText(text)) return [];
  const out = [];
  for (const [i, line] of text.split('\n').entries()) {
    const raw = line.trim();   // takes \r and a byte order mark along
    if (!raw) continue;
    let o = null;
    try { o = JSON.parse(raw); } catch { /* stays null, and null is never passed over */ }
    out.push({ o: isObject(o) ? o : null, at: i + 1 });
  }
  return out;
}

function read(text, isComplete) {
  const all = objectsOf(text);
  const lines = all.map((x) => x.o).filter((o) => o !== null && isComplete(o));
  return { lines, bad: all.length - lines.length };
}

/** @returns {{ lines: object[], bad: number }} the complete lines, and how many others there are */
export const readLedger = (text) => read(text, isLedgerLine);
/** @returns {{ lines: object[], bad: number }} lines with `field`, `line`, `text`, or with `gone`, `at` */
export const readKept = (text) => read(text, isKeptLine);

// ── Writing ──────────────────────────────────────────────────────────────────

/** One line for one save, with its line end. Throws when it is not complete. */
export function ledgerLine({ server, n, sha, at, made, app, brain, state, files = [], kept = 0, why }) {
  const o = { v: FORM, server, n, sha, at, made, app, brain, state, files, kept, why };
  const wrong = wrongInLedger(o);
  if (wrong) throw new TypeError(`cloud-ledger: a line without a right "${wrong}" is not written`);
  return markedLine(o, 'ledger');
}

/**
 * The lines that were left out of one save, to append to the kept file; '' for none. Throws when one is not complete, or
 * when two have the same place: they count as one, and the set could never be whole.
 * Each says to which set it belongs (`set`, from the content of all of them) and of how many it is one (`of`). So half of
 * one try and half of another never look like one whole, and the same lines written again are the same set.
 */
export function keptLines({ server, n, made }, left) {
  if (!isSave({ server, n }) || !isFilled(made)) throw new TypeError('cloud-ledger: kept lines need a server, a number and `made`');
  if (!Array.isArray(left)) throw new TypeError('cloud-ledger: the lines left out must be a list');
  const parts = Array.from(left, (x) => ({ field: x?.field, line: x?.line, text: x?.text }));
  const set = { made, set: markOf(JSON.stringify(parts)), of: parts.length };
  const lines = parts.map((x) => ({ v: FORM, server, n, ...set, ...x }));
  if (!lines.every(isKeptText)) throw new TypeError('cloud-ledger: a kept line needs its field, its line and its text');
  if (new Set(lines.map(placeOf)).size !== lines.length) throw new TypeError('cloud-ledger: two kept lines have the same place');
  return lines.map((o) => markedLine(o, 'kept')).join('');
}
const placeOf = (o) => `${o.line} ${o.field}`;

const saveKey = (o) => `${o.n} ${o.server}`;

/**
 * What the kept files hold: `doubts`, where a line was not understood, and of each save its sets:
 * saveKey → { server, n, at, sets: key → { made, set, of, places, gone, files } }. `gone`: how many the owner deleted;
 * `files`: the kept files that hold something of the set.
 */
function heldIn(texts) {
  const saves = new Map();
  const doubts = [];
  for (const [file, text] of texts.entries()) {
    for (const { o, at } of objectsOf(text)) {
      if (o === null || !isKeptLine(o)) { doubts.push({ why: 'not-understood', list: 'kept', file, line: at }); continue; }
      if (!saves.has(saveKey(o))) saves.set(saveKey(o), { server: o.server, n: o.n, at: null, sets: new Map() });
      const h = saves.get(saveKey(o));
      const setOf = ({ made, set, of }) => {
        const k = JSON.stringify([made, set, of]);
        if (!h.sets.has(k)) h.sets.set(k, { made, set, of, places: new Set(), gone: 0, files: new Set() });
        h.sets.get(k).files.add(file);
        return h.sets.get(k);
      };
      if (isKeptText(o)) setOf(o).places.add(placeOf(o));
      else {
        h.at = o.at;
        for (const s of o.sets) { const mine = setOf(s); mine.gone = Math.max(mine.gone, s.there); }
      }
    }
  }
  return { saves, doubts };
}
/** How many lines of a set there are, or were. Never the sum of both: it can be the same lines, written again. */
const countOf = (s) => Math.max(s.places.size, s.gone);

// ── What is proven ───────────────────────────────────────────────────────────

/**
 * What is missing of the lines that were left out, or null when all are there. The sets with the `made` of the line are the
 * ones it can mean, mostly one. ALL of them must be whole and of its size: if one has a hole, it may be the one that was
 * meant, and a whole one beside it does not say otherwise. Told is the line, and the kept files of the sets that are wrong.
 */
function missingOf(line, held) {
  const meant = [...(held.saves.get(saveKey(line))?.sets.values() ?? [])].filter((s) => s.made === line.made);
  const wrong = meant.filter((s) => s.of !== line.kept || countOf(s) !== s.of);
  if (!wrong.length && (line.kept === 0 || meant.length)) return null;
  return [...new Set(wrong.flatMap((s) => [...s.files]))];
}

/** Is the file held back, or a folder it lies in? */
function isHeldBack(file, back) {
  if (!back.size) return false;
  const parts = pathKey(file).split('/');
  for (let i = parts.length; i > 0; i--) if (back.has(parts.slice(0, i).join('/'))) return true;
  return false;
}

/**
 * The saves of this server the ledgers speak of: n → { lines: [{ line, file, at }], doubts }. `anySave`: the lines of which
 * nobody can say which save they are about.
 */
function savesIn(ledgers, server) {
  const saves = new Map(), anySave = [];
  for (const [file, text] of ledgers.entries()) {
    for (const { o, at } of objectsOf(text)) {
      const doubt = { why: 'not-understood', list: 'ledgers', file, line: at };
      if (o === null || !isFilled(o.server)) { anySave.push(doubt); continue; }
      if (o.server !== server) continue;
      if (!isWhole(o.n, 1)) { anySave.push(doubt); continue; }
      if (!saves.has(o.n)) saves.set(o.n, { lines: [], doubts: [] });
      if (isLedgerLine(o)) saves.get(o.n).lines.push({ line: o, file, at }); else saves.get(o.n).doubts.push(doubt);
    }
  }
  return { saves, anySave };
}

/**
 * The lines of a save that still have to stand: all but those the owner's press answers. Those are the ones before it in
 * the same ledger and, in another ledger, the ones with the same `made`. A clock is not asked which came first: two
 * computers have two clocks, and a text made again after the press must not go with the one before it.
 */
function openLines(lines) {
  const isPress = (l) => l.line.state === 'deleted';
  const presses = lines.filter(isPress);
  return lines.filter((l) => !isPress(l)
    && !presses.some((p) => (p.file === l.file ? p.at > l.at : p.line.made === l.line.made)));
}

/** A path as it is. One in git's quotes hides what file it is, a ledger that was not handed in for example. */
const isListed = (p) => isText(p) && !p.startsWith('"');

/** What speaks against every save at once: something is missing in what was handed in, or is older than it should be. */
function againstAll({ ledgers, kept, onGitHub, notSent }, server) {
  const out = [];
  if (!isFilled(server)) out.push({ why: 'not-handed-in', list: 'server' });
  for (const [list, value, test] of [['ledgers', ledgers, isText], ['kept', kept, isText], ['onGitHub', onGitHub, isListed], ['notSent', notSent, isPlainPath]]) {
    if (!allAre(value, test)) out.push({ why: 'not-handed-in', list });
  }
  if (out.length) return out;
  // A ledger or a kept file that is on GitHub and was not handed in can name another text, or a try that has a hole.
  const countIn = (form) => new Set(onGitHub.filter((p) => form.test(p))).size;
  if (countIn(LEDGER_FILE) > ledgers.length) out.push({ why: 'not-handed-in', list: 'ledgers' });
  if (countIn(KEPT_FILE) > kept.length) out.push({ why: 'not-handed-in', list: 'kept' });
  // One that was held back is older on GitHub than what this computer knows.
  for (const path of notSent) {
    const p = pathKey(path);
    if (p === SAVES_FOLDER || p.startsWith(`${SAVES_FOLDER}/`) || SAVES_FOLDER.startsWith(`${p}/`)) out.push({ why: 'held-back', path });
  }
  return out;
}

/** The one place that decides. `against(n)`: all that speaks against save n; an empty list is the proof. */
function judge(files, server) {
  const { ledgers, kept = [], onGitHub, notSent, settled } = files || {};
  const all = againstAll({ ledgers, kept, onGitHub, notSent }, server);
  if (all.length) return { saves: new Map(), settled: 0, against: () => all };
  const { saves, anySave } = savesIn(ledgers, server);
  if (anySave.length) return { saves: new Map(), settled: 0, against: () => anySave };

  const there = new Set(onGitHub);
  const back = new Set(notSent.map(pathKey));
  const held = heldIn(kept);
  const against = (n) => {
    const { lines, doubts } = saves.get(n) || { lines: [], doubts: [] };
    const out = [...doubts];
    if (!lines.length && !doubts.length) out.push({ why: 'no-line' });
    // Two texts for one number: nobody knows which one the server has. The owner's press does not say it either.
    if (lines.some((l) => l.line.sha !== lines[0].line.sha)) for (const l of lines) out.push({ why: 'two-texts', ...placeIn(l) });
    for (const l of openLines(lines)) {
      const { files: pages, kept: leftOut } = l.line;
      if (!pages.length && leftOut === 0) out.push({ why: 'no-place', ...placeIn(l) });
      for (const path of pages) {
        if (!there.has(slashes(path))) out.push({ why: 'not-on-github', ...placeIn(l), path });
        else if (isHeldBack(path, back)) out.push({ why: 'held-back', ...placeIn(l), path });
      }
      const missing = missingOf(l.line, held);
      if (missing) out.push({ why: 'kept-missing', ...placeIn(l) }, ...missing.map((file) => ({ why: 'kept-missing', list: 'kept', file })));
      if (leftOut > 0) out.push(...held.doubts);
    }
    return out;
  };
  return { saves, settled: isWhole(settled, 0) ? settled : 0, against };
}
const placeIn = (l) => ({ list: 'ledgers', file: l.file, line: l.at });

/** Up to where it goes. See throughOf. */
function countUp({ saves, settled, against }) {
  let n = 0;
  while (n < settled ? saves.get(n + 1)?.lines.length > 0 || !against(n + 1).length : !against(n + 1).length) n++;
  return n;
}

/**
 * The saves of this server that are proven, so that it may let them go, each with its line (of several the one made last).
 * A save that is missing here need not be made again: where a ledger has a complete line for it, it was made, and only
 * the proof is missing. Ask readLedger for that.
 * @param {{ ledgers: string[], kept?: string[], onGitHub: string[], notSent: string[] }} files  see the head of this file;
 *   `notSent` is `[]` when the backup held nothing back
 * @returns {Map<number, object>}
 */
export function savesDone(files, server) {
  const { saves, against } = judge(files, server);
  const done = new Map();
  for (const [n, { lines }] of saves) {
    if (!against(n).length) done.set(n, lines.map((l) => l.line).reduce((a, b) => (b.made >= a.made ? b : a)));
  }
  return done;
}

/**
 * The highest number for which every save from 1 up to it is proven; 0 when the first one is not.
 * `files.settled`: up to which number the server has let go already. Up to there a save needs no proof any more, because
 * pages are renamed, merged and removed later, and an old save would then stop the count for ever. It still needs a
 * complete line: the server was once told that number because of these ledgers, so one that names a save they do not know
 * is wrong, or belongs to another server.
 */
export function throughOf(files, server) {
  return countUp(judge(files, server));
}

/**
 * What stops the number: the first save that is not proven, and all that speaks against it, for the app to say and a
 * person to decide. Never empty: after the last save it is `no-line`, which is no fault when the server has no such save.
 * @returns {{ n: number, against: { why: string, list?: string, file?: number, line?: number, path?: string }[] }}
 *   `list` and `file`: which of the texts handed in (`ledgers[file]`, `kept[file]`, from 0); `line`: which line of it, from 1.
 *   `why`: `not-understood` (a line that cannot be read, or not by this app), `no-line`, `two-texts`, `no-place`,
 *   `not-on-github`, `held-back`, `kept-missing` (the line of the ledger, then the kept files whose lines do not fit it),
 *   `not-handed-in` (then `list` says what is missing)
 */
export function whatStops(files, server) {
  const j = judge(files, server);
  const n = countUp(j) + 1;
  return { n, against: j.against(n) };
}
