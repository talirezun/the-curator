/**
 * src/brain/lane-read.js — v4.18.0: the READ side of the fast lane.
 *
 * The fast lane (lane.js, run by the app) keeps a READ-ONLY cache of the
 * handoffs and save history other computers sent on their own branches
 * (`curator-state/<machine>`). This module is the ONE place a reader folds that
 * cache into what it reads. working-state.js calls it from `resolveStateRead`
 * and from the directory listings of its read functions, so every reader — Home,
 * the project page, Setup, the MCP's get_project_context — sees the same pairs.
 *
 * NO GIT AND NO CREDENTIAL HERE. The MCP server reaches this module, so it never
 * imports sync.js, never reads `.sync-config.json` and never writes to stdout.
 *
 * THE READER RULE (docs/multi-harness-architecture.md §7):
 *   · this computer's own pairs: local files only;
 *   · another computer's pair: the lane copy wins ONLY when it is NEWER than
 *     the local copy (its newest save is later than the local journal's newest
 *     record — the same writer's clock on both sides) AND the local journal is
 *     a prefix of it (line endings normalised, so a Backup repository that
 *     converts them changes nothing). A local copy that is newer, equal or
 *     diverged — the sender's lane was turned off or paused and Backup carried
 *     newer saves, or the work stream was deleted and started again — wins:
 *     when the lane's copy is not newer, Backup's copy wins (v4.18.0 audit M1).
 *     A local copy that an explicit deletion record covers counts as absent;
 *   · a pair is hidden ONLY by an explicit deletion record (a scope or project
 *     deleted on some computer at a time no earlier than the pair's newest save,
 *     and not restored since). Absence from a snapshot never hides anything.
 *
 * The cache is used only when its index names THIS knowledge folder (its real
 * path), and never when the lane folder sits inside the knowledge folder.
 * Writes never resolve into the cache: only reads call this module.
 */
import path from 'path';
import { readFile, stat, rm, open, appendFile, mkdir, lstat } from 'fs/promises';
import { statSync, realpathSync } from 'fs';
import { getStateLaneDir, getStateCacheDir } from './paths.js';
import { getDomainsDir } from './config.js';
import { writeFileAtomic } from './atomic-write.js';

export const LANE_INDEX_FILE = '.index.json';
export const LANE_INDEX_VERSION = 1;
export const DELETIONS_FILE = 'deletions.jsonl';
export const STATUS_FILE = 'status.json';
/** Own deletion records kept (newest); older ones are dropped at append time. */
export const DELETIONS_KEEP = 500;
/** The size of a deletion-record file the lane sends or accepts. */
export const DELETIONS_MAX_BYTES = 256 * 1024;

const SEG_RE = /^[a-z0-9][a-z0-9._-]*$/i;
export function laneSafeSegment(s) {
  return typeof s === 'string' && s.length > 0 && s.length <= 64 && !s.includes('..') && !/^\.+$/.test(s) && SEG_RE.test(s);
}

export function laneDir() { return getStateLaneDir(); }
export function laneCacheDir() { return getStateCacheDir(); }

function realOrNull(p) { try { return realpathSync.native(path.resolve(p)); } catch { return null; } }
function isInside(outer, inner) {
  if (!outer || !inner) return false;
  const rel = path.relative(outer, inner);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Is the lane folder usable next to this knowledge folder (and git folder)?
 * Refused when its real path is inside either (or either inside it). The lane
 * folder need not exist yet: its nearest existing ancestor is compared.
 */
function realOfMaybeMissing(p) {
  let cur = path.resolve(p);
  const tail = [];
  for (let i = 0; i < 128; i++) {
    const r = realOrNull(cur);
    if (r) return path.join(r, ...tail.reverse());
    const up = path.dirname(cur);
    if (up === cur) return null;
    tail.push(path.basename(cur));
    cur = up;
  }
  return null;
}
export function laneFolderRefusal({ domainsDir = getDomainsDir(), gitDir = null } = {}) {
  const real = realOfMaybeMissing(getStateLaneDir());
  if (!real) return 'lane-folder-unusable';
  const dom = realOrNull(domainsDir);
  if (dom && (isInside(dom, real) || isInside(real, dom))) return 'lane-folder-inside-knowledge-folder';
  const g = gitDir ? realOrNull(gitDir) : null;
  if (g && (isInside(g, real) || isInside(real, g))) return 'lane-folder-inside-git-folder';
  return null;
}

/** Remove the cache (connect, Disconnect, turning the lane off). Never throws for a missing one. */
export async function clearLaneCache() {
  _view = null;
  await rm(laneCacheDir(), { recursive: true, force: true });
  await rm(path.join(getStateLaneDir(), STATUS_FILE), { force: true });
}

// ── Deletion records (this computer's own; they ride its lane branch) ──────

/** Parse a deletion-record file's text into valid records. Untrusted input: validated per line. */
export function parseDeletionRecords(text, { max = DELETIONS_KEEP * 4 } = {}) {
  const out = [];
  if (typeof text !== 'string') return out;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let r; try { r = JSON.parse(line); } catch { continue; }
    if (!r || typeof r !== 'object' || r.v !== 1) continue;
    if (r.op !== 'delete' && r.op !== 'restore') continue;
    if (!laneSafeSegment(r.domain)) continue;
    if (typeof r.prefix !== 'string' || (r.prefix !== '' && !(r.prefix.endsWith('/') && laneSafeSegment(r.prefix.slice(0, -1))))) continue;
    if (r.scope !== null && !laneSafeSegment(r.scope)) continue;
    if (typeof r.at !== 'string' || !Number.isFinite(Date.parse(r.at))) continue;
    out.push({ v: 1, op: r.op, domain: r.domain, prefix: r.prefix, scope: r.scope, at: new Date(Date.parse(r.at)).toISOString() });
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Append one record of THIS computer: a work stream (`scope`) or a whole
 * project (`scope: null`) deleted, or restored from the trash. Called by
 * working-state.js deleteWorkStream/deleteProject and trash-items.js restore,
 * from the app or the MCP. Best-effort: a failure never fails the deletion.
 */
export async function recordStateDeletion({ op = 'delete', domain, prefix = '', scope = null, at = new Date() } = {}) {
  try {
    const rec = { v: 1, op, domain, prefix, scope: scope || null, at: (at instanceof Date ? at : new Date(at)).toISOString() };
    if (!parseDeletionRecords(JSON.stringify(rec)).length) return false;
    const dir = getStateLaneDir();
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, DELETIONS_FILE);
    await appendFile(file, JSON.stringify(rec) + '\n', { mode: 0o600 });
    // Keep the file bounded: past twice the keep, rewrite the newest DELETIONS_KEEP.
    const all = parseDeletionRecords(await readFile(file, 'utf8'), { max: Infinity });
    if (all.length > DELETIONS_KEEP * 2) {
      await writeFileAtomic(file, all.slice(-DELETIONS_KEEP).map((r) => JSON.stringify(r)).join('\n') + '\n');
    }
    _ownDel = null;
    return true;
  } catch { return false; }
}

let _ownDel = null; // { key, records }
function statKey(p) { try { const s = statSync(p); return `${s.mtimeMs}:${s.size}:${s.ino}`; } catch { return '-'; } }
export async function readOwnDeletions() {
  const file = path.join(getStateLaneDir(), DELETIONS_FILE);
  const key = file + '|' + statKey(file);
  if (_ownDel && _ownDel.key === key) return _ownDel.records;
  let text = '';
  try {
    const st = await lstat(file);
    if (st.isFile() && st.size <= DELETIONS_MAX_BYTES * 4) text = await readFile(file, 'utf8');
  } catch { text = ''; }
  const records = parseDeletionRecords(text, { max: Infinity }).slice(-DELETIONS_KEEP);
  _ownDel = { key, records };
  return records;
}

// ── The view: the cache's index, validated, memoised by its stat ──────────

let _view = null; // { key, view }
/** TEST-ONLY: forget the memoised view. */
export function __resetLaneViewForTest() { _view = null; _ownDel = null; _prefix.clear(); }

function validIndex(idx) {
  return idx && typeof idx === 'object' && idx.v === LANE_INDEX_VERSION && typeof idx.domainsReal === 'string'
    && idx.pairs && typeof idx.pairs === 'object' && idx.machines && typeof idx.machines === 'object';
}

/**
 * The lane view for this knowledge folder, or null (no cache, another
 * folder's cache, a lane folder inside the knowledge folder, or a damaged
 * index). Memoised by the index file's stat.
 */
export async function loadLaneView({ domainsDir = getDomainsDir() } = {}) {
  const cache = laneCacheDir();
  const file = path.join(cache, LANE_INDEX_FILE);
  const key = `${file}|${statKey(file)}|${domainsDir}|${statKey(path.join(getStateLaneDir(), DELETIONS_FILE))}`;
  if (_view && _view.key === key) return _view.view;
  let view = null;
  try {
    if (statKey(file) !== '-' && !laneFolderRefusal({ domainsDir })) {
      const idx = JSON.parse(await readFile(file, 'utf8'));
      const dom = realOrNull(domainsDir);
      if (validIndex(idx) && dom && idx.domainsReal === dom) {
        const pairs = new Map();
        const children = new Map();
        for (const [dir, info] of Object.entries(idx.pairs)) {
          const segs = dir.split('/');
          if (segs.length !== 4 && segs.length !== 5) continue;   // <domain>/state/[<project>/]<scope>/<machine>
          if (segs[1] !== 'state' || !segs.every(laneSafeSegment)) continue;
          if (!info || typeof info !== 'object' || info.machine !== segs[segs.length - 1]) continue;
          if (!idx.machines[info.machine]) continue;
          pairs.set(dir, {
            machine: info.machine,
            files: Array.isArray(info.files) ? info.files.filter(laneSafeSegment) : [],
            journalSize: Number.isInteger(info.journalSize) && info.journalSize >= 0 ? info.journalSize : 0,
            journalSha: typeof info.journalSha === 'string' ? info.journalSha : null,
            lastAt: typeof info.lastAt === 'string' && Number.isFinite(Date.parse(info.lastAt)) ? info.lastAt : null,
            sentAt: typeof idx.machines[info.machine].sentAt === 'string' ? idx.machines[info.machine].sentAt : null,
          });
          for (let i = 2; i < segs.length; i++) {
            const parent = segs.slice(0, i).join('/');
            if (!children.has(parent)) children.set(parent, new Set());
            children.get(parent).add(segs[i]);
          }
        }
        const others = parseDeletionRecords(Array.isArray(idx.deletions) ? idx.deletions.map((r) => JSON.stringify(r)).join('\n') : '', { max: Infinity });
        const own = await readOwnDeletions();
        view = {
          cacheRoot: realOrNull(cache) || cache,
          own: typeof idx.own === 'string' ? idx.own : null,
          machines: idx.machines,
          receivedAt: typeof idx.receivedAt === 'string' ? idx.receivedAt : null,
          pairs, children, deletions: [...own, ...others],
        };
      }
    }
  } catch { view = null; }
  _view = { key, view };
  return view;
}

/** Names of the folders the cache holds directly under `<domain>/state/<relDir>` (relDir '' = the state root). */
export function laneChildNames(view, domain, relDir) {
  if (!view) return [];
  const k = relDir ? `${domain}/state/${relDir.replace(/\/+$/, '')}` : `${domain}/state`;
  const s = view.children.get(k);
  return s ? [...s] : [];
}

// ── Prefix: is the local journal the start of the lane copy's journal? ───────
// Journals are append-only, so a lane copy that CONTINUES the local one has the
// local text as its first lines. Line endings are normalised on both sides: a
// Backup repository with core.autocrlf converts the local copy's, never the
// lane's (v4.18.0 audit M1, the Windows trigger).
const _prefix = new Map();
const PREFIX_MEMO_MAX = 4000;
const lf = (b) => b.toString('utf8').replace(/\r\n/g, '\n');
async function localIsPrefixOfLane(localJournalAbs, laneJournalAbs) {
  let ls = null;
  try { ls = await stat(localJournalAbs); } catch { return true; }          // no local journal: nothing to diverge from
  if (!ls.isFile()) return false;
  let rs;
  try { rs = await stat(laneJournalAbs); } catch { return false; }
  if (!rs.isFile()) return false;
  const key = `${localJournalAbs}|${ls.size}|${ls.mtimeMs}|${ls.ino}|${laneJournalAbs}|${rs.size}|${rs.mtimeMs}|${rs.ino}`;
  if (_prefix.has(key)) return _prefix.get(key);
  let ok = false;
  try {
    const [a, b] = await Promise.all([readFile(localJournalAbs), readFile(laneJournalAbs)]);
    const la = lf(a); const lb = lf(b);
    ok = la.length <= lb.length && lb.startsWith(la);
  } catch { ok = false; }
  if (_prefix.size > PREFIX_MEMO_MAX) _prefix.clear();
  _prefix.set(key, ok);
  return ok;
}

// ── WHICH LINE OF A SAVE HISTORY IS THE NEWEST ──────────────────────────────
// Answered here and nowhere else (v4.25.0). It stands in this file because the readers (working-state.js) and the fast
// lane (lane.js) both ask, and both import this one already.

/** Is `c` what saveWorkingState writes as `cloud`: { server, n }? Anything else there is an ordinary line's own business. */
const isCloudMark = (c) => !!c && typeof c === 'object' && typeof c.server === 'string' && c.server !== '' && Number.isSafeInteger(c.n) && c.n > 0;

/** Of a list sorted by `ms`: the place of the first at (`same`) or after a time; its length when there is none. */
function firstFrom(list, ms, same) {
  let lo = 0; let hi = list.length;
  if (hi && list[hi - 1].ms < ms) return hi;   // nearly always: they come in order
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].ms > ms || (same && list[mid].ms === ms)) hi = mid; else lo = mid + 1; }
  return lo;
}

/**
 * The lines in their order in time: the LAST one is the newest save.
 *
 * A save from the server (`cloud: {server, n}`) is appended when it ARRIVES, which can be days after a later one was
 * written. Every reader takes the last line for the newest, so without this an old note stands on top. Such a line is moved
 * back, before the later ones it was appended behind; only back, and only as far as its time asks.
 * ALL OTHER LINES KEEP THEIR ORDER: where a clock ran ahead and was put right, the last line is the newest, whatever its
 * time says, so sorting them all would bring the wrong one up for days. No such line: `lines` itself, untouched.
 */
export function placeLate(lines) {
  if (!lines.some((e) => isCloudMark(e.cloud))) return lines;
  const plain = [];   // the ordinary lines { e, ms }, in their order
  const late = [];    // those from a server { e, ms, server, n, at }, sorted by time; `at`: how many of `plain` stand before it
  const top = new Map();   // time and server → the highest number so far: seldom does one of the same moment have to be looked for
  for (const e of lines) {
    const ms = typeof e.at === 'string' ? Date.parse(e.at) : NaN;
    if (!isCloudMark(e.cloud) || Number.isNaN(ms)) { plain.push({ e, ms }); continue; }   // no time to place it by: it stays where it is
    const { server, n } = e.cloud;
    // First before every later save from a server: their times come from no clock of this computer and hold among themselves,
    // also where an ordinary line with a wrong time stands between them.
    let to = firstFrom(late, ms, false);
    // Of one server's saves of one moment the number says which is the later.
    const key = `${ms} ${server}`;
    if (top.get(key) > n) { to = firstFrom(late, ms, true); while (late[to].server !== server || late[to].n <= n) to++; }
    top.set(key, Math.max(n, top.get(key) || 0));
    // Then back over later ordinary lines, up to the first that is not. A line without a time decides nothing.
    let at = to < late.length ? late[to].at : plain.length;
    const from = to ? late[to - 1].at : 0;
    for (let i = at - 1; i >= from; i--) { if (plain[i].ms > ms) at = i; else if (!Number.isNaN(plain[i].ms)) break; }
    late.splice(to, 0, { e, ms, server, n, at });
  }
  const out = [];
  let i = 0;
  for (const x of late) { while (i < x.at) out.push(plain[i++].e); out.push(x.e); }
  while (i < plain.length) out.push(plain[i++].e);
  return out;
}

/**
 * `placed`: the END of a history, after placeLate. Is its last line the newest of the WHOLE history? An ordinary one is:
 * nothing that stands before the tail comes behind it. One from the server need not be: the newest may stand before the
 * tail. No line at all is left to the reader, as ever.
 *
 * Unless the line says so itself: `newest` is the byte at which it was written as the newest save of all, and `placeOf` (an
 * entry's place in the file) finds it exactly there, so what stands before it is what stood there then. A plain yes would not
 * do: a backup adds the lines of one computer behind those of another, and the newest there is not the newest here. A number
 * that is missing or wrong costs a longer read, never the right answer. Without `placeOf` the number is not looked at.
 */
export function newestIsSure(placed, placeOf = null) {
  const last = placed[placed.length - 1];
  return !last || !isCloudMark(last.cloud) || (!!placeOf && Number.isSafeInteger(last.newest) && last.newest === placeOf(last));
}

/** The time of the newest line in the end of a history: { at (ISO, null: none), sure }. Every line with a time counts, a plan's too. */
export function newestAt(text) {
  const lines = text.split('\n');
  const timed = [];   // from the end
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].trim()) continue;
    try { const r = JSON.parse(lines[i]); if (r && typeof r.at === 'string' && Number.isFinite(Date.parse(r.at))) timed.push(r); } catch { /* a torn line */ }
    if (timed.length === 1 && newestIsSure(timed)) break;   // nearly always: one line is read, not all
  }
  if (!timed.length) return { at: null, sure: true };
  const placed = placeLate(timed.reverse());
  return { at: new Date(Date.parse(placed[placed.length - 1].at)).toISOString(), sure: newestIsSure(placed) };
}

async function lastAtOfJournal(abs) {
  try {
    const st = await stat(abs);
    if (!st.isFile()) return null;
    const fh = await open(abs, 'r');
    try {
      const last = async (n) => { const buf = Buffer.alloc(n); await fh.read(buf, 0, n, st.size - n); return newestAt(buf.toString('utf8')); };
      const end = await last(Math.min(st.size, 64 * 1024));
      return (end.sure || st.size <= 64 * 1024 ? end : await last(st.size)).at;
    } finally { await fh.close().catch(() => {}); }
  } catch { /* none */ }
  return null;
}

/** The deletion time that hides (domain, prefix, scope), or null. A later restore lifts it. */
export function deletionCovering(deletions, domain, prefix, scope) {
  let del = null;
  let restore = null;
  for (const r of deletions || []) {
    if (r.domain !== domain || r.prefix !== prefix) continue;
    if (r.scope !== null && r.scope !== scope) continue;
    if (r.op === 'delete') { if (!del || r.at > del) del = r.at; } else if (!restore || r.at > restore) restore = r.at;
  }
  if (!del) return null;
  if (restore && restore >= del) return null;
  return del;
}

/** Split a state-relative pair-file path: `<scope>/<machine>/<file>` or `<project>/<scope>/<machine>/<file>`. */
export function parsePairRel(rel) {
  if (typeof rel !== 'string') return null;
  const s = rel.split('/');
  if (!s.every(laneSafeSegment)) return null;
  if (s.length === 3) return { prefix: '', scope: s[0], machine: s[1], file: s[2] };
  if (s.length === 4) return { prefix: `${s[0]}/`, scope: s[1], machine: s[2], file: s[3] };
  return null;
}

/**
 * Where a READ of `<domain>/state/<rel>` goes. `localAbs` is the local path
 * the caller already resolved (resolveInsideState). Returns:
 *   { abs, via: 'folder' }                          read the local file
 *   { abs, via: 'lane', from, sentAt }              read the lane copy
 *   { abs: null, hidden: true }                     an explicit deletion record hides the pair
 * A path that is not a pair file is returned unchanged ({ abs: localAbs, via: 'folder' }).
 */
export async function laneResolveRead(domain, rel, localAbs, own, { view = undefined } = {}) {
  const plain = { abs: localAbs, via: 'folder' };
  if (!localAbs) return plain;
  const p = parsePairRel(rel);
  if (!p) return plain;
  const v = view === undefined ? await loadLaneView() : view;
  if (!v) return plain;
  const dir = `${domain}/state/${p.prefix}${p.scope}/${p.machine}`;
  const info = p.machine === own ? null : v.pairs.get(dir);
  const localDir = path.dirname(localAbs);
  const localJournal = path.join(localDir, 'journal.jsonl');
  const localAt = await lastAtOfJournal(localJournal);
  const delAt = deletionCovering(v.deletions, domain, p.prefix, p.scope);
  // A local copy no newer than a deletion record that covers it counts as absent.
  const localGone = !!delAt && (!localAt || localAt <= delAt);
  let pick = 'local';
  if (info) {
    const laneJournal = path.resolve(v.cacheRoot, ...`${p.machine}/${dir}/journal.jsonl`.split('/'));
    if (!isInside(v.cacheRoot, laneJournal)) pick = 'local';
    else if (localGone || !localAt) pick = 'lane';                                   // nothing local to keep
    else if (info.lastAt && info.lastAt > localAt && await localIsPrefixOfLane(localJournal, laneJournal)) pick = 'lane';
  }
  if (delAt) {
    const at = pick === 'lane' ? info.lastAt : localAt;
    if (!at || at <= delAt) return { abs: null, hidden: true, via: pick === 'lane' ? 'lane' : 'folder' };
  }
  if (pick === 'local') return plain;
  const relCache = `${p.machine}/${dir}/${p.file}`;
  const abs = path.resolve(v.cacheRoot, ...relCache.split('/'));
  if (!isInside(v.cacheRoot, abs)) return plain;
  return { abs, via: 'lane', from: p.machine, sentAt: info.sentAt };
}

/** The lane's last facts on this computer (written by the app's lane tick), or null. Never throws. */
export async function readLaneStatusFile() {
  try {
    const t = await readFile(path.join(getStateLaneDir(), STATUS_FILE), 'utf8');
    const s = JSON.parse(t);
    if (!s || typeof s !== 'object' || s.v !== 1) return null;
    const iso = (x) => (typeof x === 'string' && Number.isFinite(Date.parse(x)) ? x : null);
    return {
      enabled: s.enabled === true,
      lastCheckedAt: iso(s.lastCheckedAt), lastSentAt: iso(s.lastSentAt), lastReceivedAt: iso(s.lastReceivedAt),
      paused: typeof s.paused === 'string' ? s.paused : null,
      lastError: s.lastError && typeof s.lastError.code === 'string' ? { code: s.lastError.code, at: iso(s.lastError.at) } : null,
    };
  } catch { return null; }
}

/**
 * THE ONE EXPORTED READ for a project (CONTRACT-v4180 §5, for the store):
 * the other computers' cached state folders of `<domain>` / `<project>`, each
 * with its source computer, when it was sent and received, its files (absolute
 * paths inside the cache, read-only), and what the reader rule decides:
 *   authoritative  the lane copy wins (it is newer than the local copy and continues it)
 *   hidden         an explicit deletion record covers it
 * `project` === domain (or ''/null) is the domain's own project. Never throws;
 * { on: false, pairs: [] } when there is no cache for this knowledge folder.
 */
export async function laneStateFor(domain, project, { own = undefined, domainsDir = getDomainsDir() } = {}) {
  const none = { on: false, checkedAt: null, pairs: [] };
  try {
    if (!laneSafeSegment(domain)) return none;
    const prefix = !project || project === domain ? '' : (laneSafeSegment(project) ? `${project}/` : null);
    if (prefix === null) return none;
    const view = await loadLaneView({ domainsDir });
    if (!view) return none;
    const me = own === undefined ? view.own : own;
    const st = await readLaneStatusFile();
    const base = `${domain}/state/${prefix}`;
    const pairs = [];
    for (const [dir, info] of view.pairs) {
      if (!dir.startsWith(base) || info.machine === me) continue;
      const rest = dir.slice(base.length).split('/');
      if (rest.length !== 2) continue;                       // <scope>/<machine> of THIS project only
      const [scope, machine] = rest;
      const rel = `${prefix}${scope}/${machine}/current.md`;
      const localAbs = path.join(domainsDir, domain, 'state', ...rel.split('/'));
      const r = await laneResolveRead(domain, rel, localAbs, me, { view });
      const files = {};
      for (const f of info.files) files[f] = path.join(view.cacheRoot, machine, ...dir.split('/'), f);
      const m = view.machines[machine] || {};
      pairs.push({
        scope, machine, from: machine, sentAt: info.sentAt || null, receivedAt: m.receivedAt || null,
        lastAt: info.lastAt, journalSize: info.journalSize, files,
        authoritative: r.via === 'lane' && !r.hidden, hidden: !!r.hidden,
      });
    }
    pairs.sort((a, b) => (a.scope + a.machine < b.scope + b.machine ? -1 : 1));
    return { on: true, checkedAt: st ? st.lastCheckedAt : null, pairs };
  } catch { return none; }
}
