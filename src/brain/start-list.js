/**
 * src/brain/start-list.js — The start list and its local store (v4.26.0).
 *
 * A start list is what an agent proposes before a person presses "Yes, start"
 * on the app's own page. Pure validation and hashing sit first; the local
 * store under `getStartDir()` (`.start/`, outside `domains/`, never synced)
 * sits below. Reachable from `mcp/`: never writes to stdout or logs anything,
 * and can put nothing in force on its own.
 */

import { createHash, randomBytes } from 'node:crypto';
import { constants as FS } from 'node:fs';
import { chmod, lstat, mkdir, open, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { getStartDir } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';
import { acquireLock } from './setup-install/lock.js';
import { isWindowsReservedName } from './reserved-names.js';
import { loadRuns, runOfList } from './start-runs-read.js';

export const START_FORMAT = 1;

export const START_HARNESSES = Object.freeze([
  'claude-desktop',
  'claude-code',
  'antigravity',
  'codex',
  'opencode',
]);

export const START_LIMITS = Object.freeze({
  maxBytes: 16384,
  maxLiveLists: 5,
  maxReadFiles: 40,
  expiryMs: 24 * 60 * 60 * 1000,
  pruneMs: 30 * 24 * 60 * 60 * 1000,
  maxName: 40,
  maxGoal: 200,
  maxNote: 80,
  maxTitle: 80,
  maxBuilds: 4,
  maxChecks: 4,
  maxAtOnce: 4,
  maxTasks: 12,
  maxLeftForYou: 6,
});

const HARNESS_SET = new Set(START_HARNESSES);
const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEGMENT_RE = /^[a-z0-9][a-z0-9._-]*$/i;
const ID_RE = /^[0-9a-f]{12}$/;
const LIST_FILE_RE = /^([0-9a-f]{12})\.json$/;
const SAFE_KEY_RE = /^[A-Za-z_][A-Za-z0-9_-]{0,39}$/;
const BAD_CHAR_RE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u;
const NON_ASCII_SPACE_RE = /(?! )\p{Zs}/u;
const TOO_MANY_MARKS_RE = /\p{M}{5}/u;
// Drawn as nothing (or as "something was here") although Unicode calls them visible: the empty
// Braille cell, the empty note head, the script fillers, the object and replacement characters.
// Without this a task of one U+2800 is a line on the page that nobody sees.
const BLANK_CHAR_RE = /[\u2800\uFFFC\uFFFD\u{1D159}\u{16FE4}\u{13441}\u{13442}\u{1107F}]/u;
// A mark with no letter before it draws itself onto whatever stands in front of the text.
const LOOSE_MARK_RE = /(?:^| )\p{M}/u;
const MAX_REVISION = 1e9;

const RESERVED_SLUGS = new Set([
  'handoffs', 'foundations', 'latest', 'state',
  'wiki', 'raw', 'conversations', 'sources',
]);

const TOP_KEYS = new Set([
  'brain', 'newBrain', 'project', 'folder', 'repository', 'goal',
  'plans', 'builds', 'checks', 'limits', 'tasks', 'leftForYou', 'note',
]);
const REQUIRED_TOP_KEYS = [
  'brain', 'newBrain', 'project', 'folder', 'repository', 'goal',
  'plans', 'builds', 'checks', 'limits', 'tasks', 'leftForYou',
];
const LIMITS_KEYS = new Set(['atOnce', 'plannerMayStart']);
const TASK_KEYS = new Set(['title', 'by']);
const ENVELOPE_KEYS = new Set(['format', 'id', 'revision', 'savedAt', 'sentAs', 'ready', 'list']);
const APP_KEYS = new Set(['format', 'shown', 'end']);
const SHOWN_KEYS = new Set(['basis', 'list', 'at']);
const END_KEYS = new Set(['state', 'at', 'runId']);
const END_STATES = new Set(['started', 'put-away', 'undone']);

const STORE_ERRORS = Object.freeze({
  'too-many-lists': 'Five lists already wait in The Curator. Ask the person to put one away.',
  'list-exists': 'You already have a list for this project. Send its list_id.',
  'list-unknown': 'There is no list with this list_id.',
  'not-your-list': 'Another agent sent this list.',
  'list-over': 'This list is over. Send a new one.',
  busy: 'Another list is being saved. Try again.',
});
const RUN_ACTIVE_ERROR = 'The person already pressed this list, so it cannot be changed or taken back. Call get_start.';

function safeRuns() {
  try { return loadRuns(); } catch { return []; }
}

function runRefusal(run) {
  if (!run) return null;
  if (run.state === 'running' || run.state === 'undoing') {
    return storeFail('list-over', { error: RUN_ACTIVE_ERROR });
  }
  return storeFail('list-over');
}

function readerError(reason, line, n) {
  switch (reason) {
    case 'too-large': return 'This list is larger than 16 KB.';
    case 'unreadable': return 'This list cannot be read.';
    case 'newer-format': return 'This list was sent by a newer version of The Curator.';
    case 'missing': return `${line} is missing.`;
    case 'unknown-field': return `${line} is not a field of a list.`;
    case 'wrong-type': return `${line} has the wrong form.`;
    case 'bad-name': return `${line} may only have small letters a to z, digits and single hyphens, at most 40.`;
    case 'bad-brain': return `${line} is not the name of a brain as list_domains gives it.`;
    case 'brain-shared': return `${n} is a copy of a brain shared with you. Your own project cannot go in there.`;
    case 'reserved-name': return `${line} is a name The Curator keeps for itself.`;
    case 'same-name': return 'The brain and the project need two different names.';
    case 'bad-character': return `${line} has a character that cannot be seen or is not plain text on one line.`;
    case 'too-long': return `${line} is longer than ${n} characters.`;
    case 'too-many': return `${line} has more than ${n} entries.`;
    case 'twice': return `${line} stands there twice.`;
    case 'unknown-agent': return `${line} is not an agent harness The Curator can connect.`;
    case 'role-clash': return `${line} cannot build and check in one project.`;
    case 'task-agent': return `${line} names an agent that does not build here.`;
    case 'unknown-kind': return `${line} is not one of the things that can be left for you.`;
    default: return 'This list cannot be read.';
  }
}

function fail(reason, line = '', n) {
  return { ok: false, reason, line, error: readerError(reason, line, n) };
}

function storeFail(reason, extra) {
  const out = { ok: false, reason, error: STORE_ERRORS[reason] };
  return extra ? Object.assign(out, extra) : out;
}

function isPlainObject(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/** Exactly what `toISOString` writes: `Date.parse` alone also takes free text in brackets. */
function isIsoTime(v) {
  if (typeof v !== 'string') return false;
  const ms = Date.parse(v);
  return Number.isFinite(ms) && new Date(ms).toISOString() === v;
}

function safeKey(k) {
  return SAFE_KEY_RE.test(k) ? k : '?';
}

function firstUnknownKey(obj, allowed, prefix) {
  for (const k of Object.keys(obj)) {
    if (!allowed.has(k)) return prefix ? `${prefix}.${safeKey(k)}` : safeKey(k);
  }
  return null;
}

function isSafeBrainSegment(s) {
  return typeof s === 'string'
    && s.length > 0
    && s.length <= 64
    && !s.includes('..')
    && !/^\.+$/.test(s)
    && SEGMENT_RE.test(s);
}

function checkExistingBrain(v) {
  if (typeof v !== 'string') return fail('wrong-type', 'brain');
  if (/^shared-/i.test(v)) return fail('brain-shared', 'brain', isSafeBrainSegment(v) ? v : '?');
  if (!isSafeBrainSegment(v)) return fail('bad-brain', 'brain');
  return null;
}

function checkName(v, line) {
  if (typeof v !== 'string') return fail('wrong-type', line);
  if (v.length === 0) return fail('missing', line);
  if (v.length > START_LIMITS.maxName || !NAME_RE.test(v)) return fail('bad-name', line);
  if (isWindowsReservedName(v) || v.startsWith('shared-') || RESERVED_SLUGS.has(v)) {
    return fail('reserved-name', line);
  }
  return null;
}

function checkFreeText(v, line, maxLen) {
  if (typeof v !== 'string') return fail('wrong-type', line);
  if (v.length === 0) return fail('missing', line);
  if (
    v.normalize('NFC') !== v
    || BAD_CHAR_RE.test(v)
    || NON_ASCII_SPACE_RE.test(v)
    || v.startsWith(' ')
    || v.endsWith(' ')
    || v.includes('  ')
    || TOO_MANY_MARKS_RE.test(v)
    || BLANK_CHAR_RE.test(v)
    || LOOSE_MARK_RE.test(v)
  ) {
    return fail('bad-character', line);
  }
  if ([...v].length > maxLen) return fail('too-long', line, maxLen);
  return null;
}

export function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) {
    return '[' + v.map((x) => (x === undefined ? 'null' : canonical(x))).join(',') + ']';
  }
  const parts = [];
  for (const k of Object.keys(v).sort()) {
    if (v[k] === undefined) continue;
    parts.push(JSON.stringify(k) + ':' + canonical(v[k]));
  }
  return '{' + parts.join(',') + '}';
}

export function listHash(list) {
  return createHash('sha256').update(canonical(list), 'utf8').digest('hex');
}

export function readList(value) {
  if (!isPlainObject(value)) return fail('unreadable', '');
  let rawJson;
  try { rawJson = JSON.stringify(value); } catch { return fail('unreadable', ''); }
  if (typeof rawJson !== 'string') return fail('unreadable', '');
  if (Buffer.byteLength(rawJson, 'utf8') > START_LIMITS.maxBytes) return fail('too-large', '');

  const badTop = firstUnknownKey(value, TOP_KEYS, '');
  if (badTop) return fail('unknown-field', badTop);
  for (const k of REQUIRED_TOP_KEYS) {
    if (!Object.hasOwn(value, k) || value[k] === undefined) return fail('missing', k);
  }

  let err;
  if (typeof value.newBrain !== 'boolean') return fail('wrong-type', 'newBrain');
  if ((err = value.newBrain ? checkName(value.brain, 'brain') : checkExistingBrain(value.brain))) return err;
  if ((err = checkName(value.project, 'project'))) return err;
  if ((err = checkName(value.folder, 'folder'))) return err;
  if (value.brain.toLowerCase() === value.project.toLowerCase()) return fail('same-name', 'project');

  if ((err = checkFreeText(value.goal, 'goal', START_LIMITS.maxGoal))) return err;
  const hasNote = Object.hasOwn(value, 'note') && value.note !== undefined;
  if (hasNote && (err = checkFreeText(value.note, 'note', START_LIMITS.maxNote))) return err;

  if (typeof value.repository !== 'boolean') return fail('wrong-type', 'repository');

  if (typeof value.plans !== 'string') return fail('wrong-type', 'plans');
  if (value.plans.length === 0) return fail('missing', 'plans');
  if (!HARNESS_SET.has(value.plans)) return fail('unknown-agent', 'plans');

  if (!Array.isArray(value.builds)) return fail('wrong-type', 'builds');
  if (value.builds.length === 0) return fail('missing', 'builds');
  if (value.builds.length > START_LIMITS.maxBuilds) return fail('too-many', 'builds', START_LIMITS.maxBuilds);
  const buildSet = new Set();
  const builds = [];
  for (let i = 0; i < value.builds.length; i++) {
    const id = value.builds[i];
    const line = `builds[${i}]`;
    if (typeof id !== 'string') return fail('wrong-type', line);
    if (id.length === 0) return fail('missing', line);
    if (!HARNESS_SET.has(id)) return fail('unknown-agent', line);
    if (buildSet.has(id)) return fail('twice', line);
    buildSet.add(id);
    builds.push(id);
  }

  if (!Array.isArray(value.checks)) return fail('wrong-type', 'checks');
  if (value.checks.length > START_LIMITS.maxChecks) return fail('too-many', 'checks', START_LIMITS.maxChecks);
  const checkSet = new Set();
  const checks = [];
  for (let i = 0; i < value.checks.length; i++) {
    const id = value.checks[i];
    const line = `checks[${i}]`;
    if (typeof id !== 'string') return fail('wrong-type', line);
    if (id.length === 0) return fail('missing', line);
    if (!HARNESS_SET.has(id)) return fail('unknown-agent', line);
    if (checkSet.has(id)) return fail('twice', line);
    if (buildSet.has(id) || id === value.plans) return fail('role-clash', line);
    checkSet.add(id);
    checks.push(id);
  }

  if (!isPlainObject(value.limits)) return fail('wrong-type', 'limits');
  const badLim = firstUnknownKey(value.limits, LIMITS_KEYS, 'limits');
  if (badLim) return fail('unknown-field', badLim);
  if (!Object.hasOwn(value.limits, 'atOnce') || value.limits.atOnce === undefined) return fail('missing', 'limits.atOnce');
  if (!Object.hasOwn(value.limits, 'plannerMayStart') || value.limits.plannerMayStart === undefined) {
    return fail('missing', 'limits.plannerMayStart');
  }
  const { atOnce, plannerMayStart: rawPms } = value.limits;
  if (!Number.isInteger(atOnce) || atOnce < 1 || atOnce > START_LIMITS.maxAtOnce) {
    return fail('wrong-type', 'limits.atOnce');
  }
  if (!Array.isArray(rawPms)) return fail('wrong-type', 'limits.plannerMayStart');
  const pmsSet = new Set();
  const plannerMayStart = [];
  for (let i = 0; i < rawPms.length; i++) {
    const id = rawPms[i];
    const line = `limits.plannerMayStart[${i}]`;
    if (typeof id !== 'string') return fail('wrong-type', line);
    if (id.length === 0) return fail('missing', line);
    if (!HARNESS_SET.has(id)) return fail('unknown-agent', line);
    if (pmsSet.has(id)) return fail('twice', line);
    if (id === value.plans || (!buildSet.has(id) && !checkSet.has(id))) return fail('wrong-type', line);
    pmsSet.add(id);
    plannerMayStart.push(id);
  }

  if (!Array.isArray(value.tasks)) return fail('wrong-type', 'tasks');
  if (value.tasks.length === 0) return fail('missing', 'tasks');
  if (value.tasks.length > START_LIMITS.maxTasks) return fail('too-many', 'tasks', START_LIMITS.maxTasks);
  const tasks = [];
  for (let i = 0; i < value.tasks.length; i++) {
    const t = value.tasks[i];
    const base = `tasks[${i}]`;
    if (!isPlainObject(t)) return fail('wrong-type', base);
    const badT = firstUnknownKey(t, TASK_KEYS, base);
    if (badT) return fail('unknown-field', badT);
    if (!Object.hasOwn(t, 'title') || t.title === undefined) return fail('missing', `${base}.title`);
    if (!Object.hasOwn(t, 'by') || t.by === undefined) return fail('missing', `${base}.by`);
    if ((err = checkFreeText(t.title, `${base}.title`, START_LIMITS.maxTitle))) return err;
    if (typeof t.by !== 'string') return fail('wrong-type', `${base}.by`);
    if (t.by.length === 0) return fail('missing', `${base}.by`);
    if (!HARNESS_SET.has(t.by)) return fail('unknown-agent', `${base}.by`);
    if (!buildSet.has(t.by)) return fail('task-agent', `${base}.by`);
    tasks.push({ title: t.title, by: t.by });
  }

  if (!Array.isArray(value.leftForYou)) return fail('wrong-type', 'leftForYou');
  if (value.leftForYou.length > START_LIMITS.maxLeftForYou) {
    return fail('too-many', 'leftForYou', START_LIMITS.maxLeftForYou);
  }
  const roleSet = new Set([value.plans, ...buildSet, ...checkSet]);
  const seenLeft = new Set();
  const leftForYou = [];
  for (let i = 0; i < value.leftForYou.length; i++) {
    const item = value.leftForYou[i];
    const base = `leftForYou[${i}]`;
    if (!isPlainObject(item)) return fail('wrong-type', base);
    if (!Object.hasOwn(item, 'kind') || item.kind === undefined) return fail('missing', `${base}.kind`);
    if (typeof item.kind !== 'string') return fail('wrong-type', `${base}.kind`);
    if (item.kind.length === 0) return fail('missing', `${base}.kind`);
    if (item.kind === 'sign-in') {
      const badL = firstUnknownKey(item, new Set(['kind', 'harness']), base);
      if (badL) return fail('unknown-field', badL);
      if (!Object.hasOwn(item, 'harness') || item.harness === undefined) return fail('missing', `${base}.harness`);
      if (typeof item.harness !== 'string') return fail('wrong-type', `${base}.harness`);
      if (item.harness.length === 0) return fail('missing', `${base}.harness`);
      if (!HARNESS_SET.has(item.harness)) return fail('unknown-agent', `${base}.harness`);
      if (!roleSet.has(item.harness)) return fail('wrong-type', `${base}.harness`);
      const key = `sign-in:${item.harness}`;
      if (seenLeft.has(key)) return fail('twice', base);
      seenLeft.add(key);
      leftForYou.push({ kind: 'sign-in', harness: item.harness });
    } else if (item.kind === 'sign-in-github') {
      if (!value.repository) return fail('unknown-kind', `${base}.kind`);
      const badL = firstUnknownKey(item, new Set(['kind']), base);
      if (badL) return fail('unknown-field', badL);
      if (seenLeft.has('sign-in-github')) return fail('twice', base);
      seenLeft.add('sign-in-github');
      leftForYou.push({ kind: 'sign-in-github' });
    } else {
      return fail('unknown-kind', `${base}.kind`);
    }
  }

  const out = {
    brain: value.brain,
    newBrain: value.newBrain,
    project: value.project,
    folder: value.folder,
    repository: value.repository,
    goal: value.goal,
    plans: value.plans,
    builds,
    checks,
    limits: { atOnce, plannerMayStart },
    tasks,
    leftForYou,
  };
  if (hasNote) out.note = value.note;
  return { ok: true, list: out };
}

function isLiveState(s) {
  return s !== 'started' && s !== 'refused' && s !== 'ended';
}

export function stateOf(entry, live, { now = Date.now(), basis } = {}) {
  const end = entry && entry.app && entry.app.end;
  if (end) {
    if (end.state === 'started') return 'started';
    if (end.state === 'put-away' || end.state === 'undone') return 'refused';
  }
  if (entry && entry.reason === 'newer-format') return 'ended';
  const savedMs = entry && typeof entry.savedAt === 'string' ? Date.parse(entry.savedAt) : NaN;
  // Both ways: a time far ahead (a clock that jumped, a file written by hand) would never end.
  if (Number.isFinite(savedMs) && Math.abs(now - savedMs) > START_LIMITS.expiryMs) return 'ended';
  if (!entry || !entry.list || entry.reason || entry._appBroken) return 'unreadable';
  if (Array.isArray(live)) {
    for (const other of live) {
      if (!other || other.id === entry.id) continue;
      if (other.list && other.list.project === entry.list.project) return 'two-lists';
    }
  }
  if (!entry.ready) return 'draft';
  const shown = entry.app && entry.app.shown;
  if (shown) {
    if (basis !== undefined) {
      if (shown.basis !== basis) return 'changed';
    } else {
      const h = entry.hash || listHash(entry.list);
      const sh = shown.list ? listHash(shown.list) : null;
      if (sh !== h) return 'changed';
    }
  }
  return 'ready';
}

// ── Local store (<getStartDir()>) ────────────────────────────────────────────

const listsDir = () => path.join(getStartDir(), 'lists');
const lockFile = () => path.join(getStartDir(), 'lock');
const listFilePath = (id) => path.join(listsDir(), `${id}.json`);
const appFilePath = (id) => path.join(listsDir(), `${id}.app.json`);

async function isLink(p) {
  try { return (await lstat(p)).isSymbolicLink(); } catch { return false; }
}

/** `.start/` or `lists/` being a link would lead every read, write and chmod elsewhere. */
async function storeIsLinked() {
  return (await isLink(getStartDir())) || (await isLink(listsDir()));
}

async function ensureDir0700(dir) {
  if (await isLink(dir)) throw Object.assign(new Error('The start-list folder is a link.'), { code: 'ELOOP' });
  await mkdir(dir, { recursive: true, mode: 0o700 });
  if (process.platform !== 'win32') await chmod(dir, 0o700);
}

async function readBoundedFile(filePath) {
  let st;
  try { st = await lstat(filePath); } catch (err) {
    if (err && err.code === 'ENOENT') return { status: 'missing' };
    return { status: 'unreadable', mtimeMs: null };
  }
  if (st.isSymbolicLink()) return { status: 'symlink' };
  if (!st.isFile()) return { status: 'unreadable', mtimeMs: st.mtimeMs };
  if (st.size > START_LIMITS.maxBytes) return { status: 'too-large', mtimeMs: st.mtimeMs };
  // The file is opened once, never through a link, and never read past the cap: what was looked
  // at above may have been exchanged since. Bytes that are no UTF-8 are refused, not replaced.
  let fh;
  try {
    fh = await open(filePath, FS.O_RDONLY | (FS.O_NOFOLLOW || 0) | (FS.O_NONBLOCK || 0));
    if (!(await fh.stat()).isFile()) return { status: 'unreadable', mtimeMs: st.mtimeMs };
    const buf = Buffer.alloc(START_LIMITS.maxBytes + 1);
    let n = 0;
    while (n < buf.length) {
      const { bytesRead } = await fh.read(buf, n, buf.length - n, n);
      if (bytesRead === 0) break;
      n += bytesRead;
    }
    if (n > START_LIMITS.maxBytes) return { status: 'too-large', mtimeMs: st.mtimeMs };
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buf.subarray(0, n));
    return { status: 'ok', text, mtimeMs: st.mtimeMs };
  } catch (err) {
    if (err && err.code === 'ENOENT') return { status: 'missing' };
    if (err && err.code === 'ELOOP') return { status: 'symlink' };
    return { status: 'unreadable', mtimeMs: st.mtimeMs };
  } finally {
    if (fh) await fh.close().catch(() => {});
  }
}

function isValidShown(v) {
  if (v === null) return true;
  if (!isPlainObject(v) || firstUnknownKey(v, SHOWN_KEYS, 'shown')) return false;
  // Its list is drawn too ("changed", old and new) and hashed: the same reader decides. Unread, one
  // deeply nested file made every list vanish from loadLists and every saveList throw.
  return typeof v.basis === 'string' && v.basis.length <= 64 && isIsoTime(v.at) && readList(v.list).ok;
}

function isValidEnd(v) {
  if (v === null) return true;
  if (!isPlainObject(v) || firstUnknownKey(v, END_KEYS, 'end')) return false;
  if (!END_STATES.has(v.state) || !isIsoTime(v.at)) return false;
  // The run id becomes part of a file name in runs/.
  if (Object.hasOwn(v, 'runId') && v.runId !== undefined && !isSafeBrainSegment(v.runId)) return false;
  return true;
}

async function readAppFile(id) {
  const res = await readBoundedFile(appFilePath(id));
  if (res.status === 'missing') return { status: 'missing', app: null };
  if (res.status === 'too-large') return { status: 'broken', reason: 'too-large', error: readerError('too-large') };
  if (res.status !== 'ok') return { status: 'broken', reason: 'unreadable', error: readerError('unreadable') };
  let obj;
  try { obj = JSON.parse(res.text); } catch {
    return { status: 'broken', reason: 'unreadable', error: readerError('unreadable') };
  }
  if (!isPlainObject(obj)) return { status: 'broken', reason: 'unreadable', error: readerError('unreadable') };
  if (Number.isInteger(obj.format) && obj.format > START_FORMAT) {
    return { status: 'newer-format', reason: 'newer-format', error: readerError('newer-format') };
  }
  if (
    obj.format !== START_FORMAT
    || firstUnknownKey(obj, APP_KEYS, '')
    || !Object.hasOwn(obj, 'shown')
    || !Object.hasOwn(obj, 'end')
    || !isValidShown(obj.shown)
    || !isValidEnd(obj.end)
  ) {
    return { status: 'broken', reason: 'unreadable', error: readerError('unreadable') };
  }
  return { status: 'ok', app: { format: START_FORMAT, shown: obj.shown, end: obj.end } };
}

async function readListEntryRaw(id) {
  const res = await readBoundedFile(listFilePath(id));
  if (res.status === 'missing' || res.status === 'symlink') return null;
  const mtimeIso = Number.isFinite(res.mtimeMs) ? new Date(res.mtimeMs).toISOString() : null;
  const appRes = await readAppFile(id);
  const baseApp = appRes.status === 'ok' ? appRes.app : null;

  if (res.status !== 'ok') {
    const reason = res.status === 'too-large' ? 'too-large' : 'unreadable';
    return {
      id, sentAs: null, ready: false, savedAt: mtimeIso, revision: 0,
      reason, error: readerError(reason), list: null, hash: null, app: baseApp,
      _envelopeOk: false, _appBroken: appRes.status === 'broken',
    };
  }

  let env;
  try { env = JSON.parse(res.text); } catch {
    return {
      id, sentAs: null, ready: false, savedAt: mtimeIso, revision: 0,
      reason: 'unreadable', error: readerError('unreadable'), list: null, hash: null, app: baseApp,
      _envelopeOk: false, _appBroken: appRes.status === 'broken',
    };
  }
  if (!isPlainObject(env)) {
    return {
      id, sentAs: null, ready: false, savedAt: mtimeIso, revision: 0,
      reason: 'unreadable', error: readerError('unreadable'), list: null, hash: null, app: baseApp,
      _envelopeOk: false, _appBroken: appRes.status === 'broken',
    };
  }
  if (Number.isInteger(env.format) && env.format > START_FORMAT) {
    const savedAt = isIsoTime(env.savedAt) ? env.savedAt : mtimeIso;
    return {
      id,
      sentAs: HARNESS_SET.has(env.sentAs) ? env.sentAs : null,
      ready: typeof env.ready === 'boolean' ? env.ready : false,
      savedAt,
      revision: Number.isInteger(env.revision) ? env.revision : 0,
      reason: 'newer-format', error: readerError('newer-format'),
      list: null, hash: null, app: baseApp,
      _envelopeOk: false, _appBroken: appRes.status === 'broken',
    };
  }

  const envelopeValid = env.format === START_FORMAT
    && !firstUnknownKey(env, ENVELOPE_KEYS, '')
    && env.id === id
    && Number.isInteger(env.revision) && env.revision >= 1 && env.revision <= MAX_REVISION
    && isIsoTime(env.savedAt)
    && HARNESS_SET.has(env.sentAs)
    && typeof env.ready === 'boolean'
    && Object.hasOwn(env, 'list');

  if (!envelopeValid) {
    return {
      id, sentAs: null, ready: false, savedAt: mtimeIso, revision: 0,
      reason: 'unreadable', error: readerError('unreadable'), list: null, hash: null, app: baseApp,
      _envelopeOk: false, _appBroken: appRes.status === 'broken',
    };
  }

  if (appRes.status === 'newer-format') {
    return {
      id, sentAs: env.sentAs, ready: env.ready, savedAt: env.savedAt, revision: env.revision,
      reason: 'newer-format', error: appRes.error, list: null, hash: null, app: null,
      _envelopeOk: true, _appBroken: false,
    };
  }
  if (appRes.status === 'broken') {
    return {
      id, sentAs: env.sentAs, ready: env.ready, savedAt: env.savedAt, revision: env.revision,
      reason: appRes.reason, error: appRes.error, list: null, hash: null, app: null,
      _envelopeOk: true, _appBroken: true,
    };
  }

  const parsed = readList(env.list);
  if (!parsed.ok) {
    return {
      id, sentAs: env.sentAs, ready: env.ready, savedAt: env.savedAt, revision: env.revision,
      reason: parsed.reason, line: parsed.line, error: parsed.error,
      list: null, hash: null, app: baseApp,
      _envelopeOk: true, _appBroken: false,
    };
  }
  return {
    id, sentAs: env.sentAs, ready: env.ready, savedAt: env.savedAt, revision: env.revision,
    list: parsed.list, hash: listHash(parsed.list), app: baseApp,
    _envelopeOk: true, _appBroken: false,
  };
}

function finalizeEntry(raw, state) {
  const out = {
    id: raw.id,
    sentAs: raw.sentAs,
    ready: raw.ready,
    savedAt: raw.savedAt,
    revision: raw.revision,
    state,
    list: raw.list,
    hash: raw.hash,
    app: raw.app,
  };
  if (raw.line !== undefined) out.line = raw.line;
  if (raw.reason) out.reason = raw.reason;
  if (raw.error) out.error = raw.error;
  if (raw.app && raw.app.end && raw.app.end.state === 'undone') out.undone = true;
  return out;
}

async function readAllRaw() {
  if (await storeIsLinked()) return [];
  let names;
  try { names = await readdir(listsDir()); } catch { return []; }
  const items = [];
  for (const name of names) {
    const m = LIST_FILE_RE.exec(name);
    if (!m) continue;
    let st;
    try { st = await lstat(path.join(listsDir(), name)); } catch { continue; }
    if (st.isSymbolicLink()) continue;
    items.push({ id: m[1], mtimeMs: st.mtimeMs });
  }
  items.sort((a, b) => (b.mtimeMs - a.mtimeMs) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const entries = [];
  for (const it of items) {
    const raw = await readListEntryRaw(it.id);
    if (raw) entries.push(raw);
  }
  return entries;
}

export async function loadLists({ now = Date.now() } = {}) {
  try {
    // All are read, at most 40 come back, the live ones first: a second list for one project that
    // stood behind the cap left the first one `ready` here and `two-lists` in loadList.
    const all = await readAllRaw();
    const runs = safeRuns();
    const live = all.filter((e) => isLiveState(stateOf(e, [], { now })) && !runOfList(runs, e));
    const liveSet = new Set(live);
    const shown = [...live, ...all.filter((e) => !liveSet.has(e))].slice(0, START_LIMITS.maxReadFiles);
    return shown.map((e) => finalizeEntry(e, stateOf(e, liveSet.has(e) ? live : [], { now })));
  } catch {
    return [];
  }
}

export async function loadList(id, { now = Date.now() } = {}) {
  try {
    if (typeof id !== 'string' || !ID_RE.test(id)) return null;
    if (await storeIsLinked()) return null;
    const raw = await readListEntryRaw(id);
    if (!raw) return null;
    const all = await readAllRaw();
    const runs = safeRuns();
    const live = all.filter((e) => isLiveState(stateOf(e, [], { now })) && !runOfList(runs, e));
    const isLive = live.some((e) => e.id === raw.id);
    return finalizeEntry(raw, stateOf(raw, isLive ? live : [], { now }));
  } catch {
    return null;
  }
}

export async function saveList({ listId, sentAs, ready, list } = {}, { now = Date.now() } = {}) {
  if (typeof ready !== 'boolean') return fail('wrong-type', 'ready');
  if (typeof sentAs !== 'string' || sentAs.length === 0) return fail('wrong-type', 'sentAs');
  if (!HARNESS_SET.has(sentAs)) return fail('unknown-agent', 'sentAs'); // the page says "Sent as {name}"
  const checked = readList(list);
  if (!checked.ok) return checked;
  const cleanList = checked.list;
  const hash = listHash(cleanList);

  await ensureDir0700(getStartDir());
  await ensureDir0700(listsDir());
  const lock = acquireLock(lockFile());
  if (!lock.ok) return storeFail('busy');
  try {
    const savedAt = new Date(now).toISOString();
    const all = await readAllRaw();
    const runs = loadRuns();
    const live = all.filter((e) => isLiveState(stateOf(e, [], { now })) && !runOfList(runs, e));

    if (listId !== undefined && listId !== null) {
      if (typeof listId !== 'string' || !ID_RE.test(listId)) return storeFail('list-unknown');
      const existing = all.find((e) => e.id === listId);
      if (!existing) return storeFail('list-unknown');
      if (existing.reason === 'newer-format') return storeFail('list-over');
      if (!existing._envelopeOk) return storeFail('list-unknown');
      if (existing.sentAs !== sentAs) return storeFail('not-your-list');
      const runErr = runRefusal(runOfList(runs, existing));
      if (runErr) return runErr;
      if (existing._appBroken || !isLiveState(stateOf(existing, live, { now }))) {
        return storeFail('list-over');
      }
      const revision = (existing.hash !== hash || existing.ready !== ready)
        ? existing.revision + 1 : existing.revision;
      const envelope = { format: START_FORMAT, id: listId, revision, savedAt, sentAs, ready, list: cleanList };
      const body = JSON.stringify(envelope);
      if (Buffer.byteLength(body, 'utf8') > START_LIMITS.maxBytes) return fail('too-large', '');
      await writeFileAtomic(listFilePath(listId), body, { mode: 0o600 });
      const updated = { id: listId, sentAs, ready, savedAt, revision, list: cleanList, hash, app: existing.app };
      const nextLive = live.map((e) => (e.id === listId ? updated : e));
      return { ok: true, listId, revision, hash, state: stateOf(updated, nextLive, { now }) };
    }

    const dup = live.find((e) => e.sentAs === sentAs && e.list && e.list.project === cleanList.project);
    if (dup) return storeFail('list-exists', { list_id: dup.id });
    if (live.length >= START_LIMITS.maxLiveLists) return storeFail('too-many-lists');

    let id = null;
    for (let i = 0; i < 10; i++) {
      const cand = randomBytes(6).toString('hex');
      if (!all.some((e) => e.id === cand)) { id = cand; break; }
    }
    const envelope = { format: START_FORMAT, id, revision: 1, savedAt, sentAs, ready, list: cleanList };
    const body = JSON.stringify(envelope);
    if (Buffer.byteLength(body, 'utf8') > START_LIMITS.maxBytes) return fail('too-large', '');
    await writeFileAtomic(listFilePath(id), body, { mode: 0o600 });
    const created = { id, sentAs, ready, savedAt, revision: 1, list: cleanList, hash, app: null };
    return { ok: true, listId: id, revision: 1, hash, state: stateOf(created, [...live, created], { now }) };
  } finally {
    lock.release();
  }
}

export async function withdrawList({ listId, sentAs } = {}, { now = Date.now() } = {}) {
  if (typeof listId !== 'string' || !ID_RE.test(listId)) return storeFail('list-unknown');
  if (typeof sentAs !== 'string' || sentAs.length === 0) return storeFail('not-your-list');

  await ensureDir0700(getStartDir());
  await ensureDir0700(listsDir());
  const lock = acquireLock(lockFile());
  if (!lock.ok) return storeFail('busy');
  try {
    const existing = await readListEntryRaw(listId);
    if (!existing) return storeFail('list-unknown');
    if (existing.reason === 'newer-format') return storeFail('list-over');
    if (!existing._envelopeOk) return storeFail('list-unknown');
    if (existing.sentAs !== sentAs) return storeFail('not-your-list');
    const runErr = runRefusal(runOfList(loadRuns(), existing));
    if (runErr) return runErr;
    if (existing._appBroken || !isLiveState(stateOf(existing, [], { now }))) {
      return storeFail('list-over');
    }
    for (const p of [listFilePath(listId), appFilePath(listId)]) {
      try { await unlink(p); } catch (err) { if (!err || err.code !== 'ENOENT') throw err; }
    }
    return { ok: true };
  } finally {
    lock.release();
  }
}

export async function writeApp(id, patch) {
  if (typeof id !== 'string' || !ID_RE.test(id)) return storeFail('list-unknown');
  if (!isPlainObject(patch)) return fail('wrong-type', 'patch');

  await ensureDir0700(getStartDir());
  await ensureDir0700(listsDir());
  const lock = acquireLock(lockFile());
  if (!lock.ok) return storeFail('busy');
  try {
    let st;
    try { st = await lstat(listFilePath(id)); } catch { return storeFail('list-unknown'); }
    if (!st.isFile() || st.isSymbolicLink()) return storeFail('list-unknown');

    try {
      const ast = await lstat(appFilePath(id));
      if (ast.isSymbolicLink()) return fail('unreadable', '');
    } catch (err) {
      if (!err || err.code !== 'ENOENT') return fail('unreadable', '');
    }

    const cur = await readAppFile(id);
    // A newer version's app file is never written over. A broken one may hide an
    // end: only a patch that sets an end may replace it, or the list could turn ready again.
    if (cur.status === 'newer-format') return fail('newer-format', '');
    if (cur.status === 'broken' && !patch.end) return fail('unreadable', '');
    const base = cur.status === 'ok' ? cur.app : { format: START_FORMAT, shown: null, end: null };
    const next = {
      format: START_FORMAT,
      shown: Object.hasOwn(patch, 'shown') ? patch.shown : base.shown,
      end: Object.hasOwn(patch, 'end') ? patch.end : base.end,
    };
    if (!isValidShown(next.shown)) return fail('wrong-type', 'shown');
    if (!isValidEnd(next.end)) return fail('wrong-type', 'end');
    // An end is never taken back, and what was started is not "put away" afterwards.
    if (base.end && (!next.end || (next.end.state === 'put-away' && base.end.state !== 'put-away'))) {
      return storeFail('list-over');
    }

    const body = JSON.stringify(next);
    if (Buffer.byteLength(body, 'utf8') > START_LIMITS.maxBytes) return fail('too-large', '');
    await writeFileAtomic(appFilePath(id), body, { mode: 0o600 });
    return { ok: true };
  } finally {
    lock.release();
  }
}

export async function pruneLists({ now = Date.now() } = {}) {
  if (await storeIsLinked()) return { ok: true, removed: 0 };
  try { await readdir(listsDir()); } catch { return { ok: true, removed: 0 }; }
  await ensureDir0700(getStartDir());
  const lock = acquireLock(lockFile());
  if (!lock.ok) return storeFail('busy');
  try {
    let names;
    try { names = await readdir(listsDir()); } catch { return { ok: true, removed: 0 }; }
    let removed = 0;
    for (const name of names) {
      const m = LIST_FILE_RE.exec(name);
      if (!m) continue;
      const id = m[1];
      const file = path.join(listsDir(), name);
      let st;
      try { st = await lstat(file); } catch { continue; }
      if (st.isSymbolicLink()) continue;
      const raw = await readListEntryRaw(id);
      let savedMs = raw && typeof raw.savedAt === 'string' ? Date.parse(raw.savedAt) : st.mtimeMs;
      if (savedMs - now > START_LIMITS.expiryMs) savedMs = st.mtimeMs; // a time far ahead: the file's own counts
      if (Number.isFinite(savedMs) && now - savedMs > START_LIMITS.pruneMs) {
        for (const p of [file, appFilePath(id)]) {
          try { await unlink(p); } catch (err) { if (!err || err.code !== 'ENOENT') throw err; }
        }
        removed++;
      }
    }
    return { ok: true, removed };
  } finally {
    lock.release();
  }
}
