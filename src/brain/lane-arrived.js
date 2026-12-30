/**
 * src/brain/lane-arrived.js — F44: WHICH WAITING HANDOFFS ARE ALREADY HERE.
 *
 * Backup's reading of GitHub says which files it would bring in. The fast lane
 * may have brought the same handoff minutes ago: then "Back up now before you
 * start the agent" asks for a press that changes nothing the agent reads.
 *
 * THE SAFETY RULE: a handoff that has NOT arrived is never hidden. Content is
 * compared, never a time, and every doubt keeps the need. A waiting file counts
 * as here ONLY when all of this holds:
 *   · it belongs to a pair (one agent on one computer) whose lane copy is what a
 *     read on this computer returns (lane-read.js laneResolveRead);
 *   · the lane's journal begins with the WHOLE journal on GitHub, at a line end;
 *   · the lane's copy of the file says the same, or the lane's journal goes on
 *     past the one on GitHub (a later save replaced that text).
 * One file of a pair that is not here keeps the whole pair waiting.
 *
 * Used by the setup check (routes/setup.js: Home, the project page, Setup, the
 * widget) and by routes/computers.js. Reads only; one git child per change of
 * GitHub's copy or of the lane's, shared by every caller.
 */
import path from 'path';
import { readFile } from 'fs/promises';
import { getDomainsDir } from './config.js';
import { loadLaneView, laneResolveRead, laneSafeSegment } from './lane-read.js';
import { WORKERS_FILENAME } from './workers.js';

const lf = (b) => b.toString('utf8').replace(/\r\n/g, '\n');

/** `<domain>/state/[<project>/]<scope>/<machine>/<file>` → its pair, or null. */
function pairOf(file) {
  const s = String(file || '').split('/');
  if ((s.length !== 5 && s.length !== 6) || s[1] !== 'state' || !s.every(laneSafeSegment)) return null;
  return { domain: s[0], dir: s.slice(0, -1).join('/'), rel: s.slice(2, -1).join('/'), machine: s[s.length - 2], name: s[s.length - 1] };
}

/** Does `longer` begin with all of `start`, ending at a line end? → 'same' | 'more' | null. Pure. */
export function journalContinues(start, longer) {
  if (!start.trim() || !longer.startsWith(start)) return null;
  const rest = longer.slice(start.length);
  if (!rest.trim()) return 'same';
  return start.endsWith('\n') || rest.startsWith('\n') ? 'more' : null;
}

let _kept = { view: null, key: null, value: null };
/** TEST-ONLY */
export function __resetLaneArrived() { _kept = { view: null, key: null, value: null }; }

/**
 * @param {string[]} files  paths GitHub holds and Backup has not brought in
 * @returns {Promise<Set<string>>} those whose handoff this computer already reads; empty in any doubt. Never throws.
 */
export async function arrivedByLane(files) {
  try {
    const view = await loadLaneView();
    if (!view) return new Set();
    const pairs = new Map();
    for (const f of Array.isArray(files) ? files : []) {
      const p = pairOf(f);
      if (!p || !view.pairs.has(p.dir)) continue;
      // v4.26.0 (W4): workers.json* (including .unreadable, .kept-*) is not a handoff save — never counted as an arrived save
      // and never blocks a pair whose handoff already arrived by lane.
      if (p.name.startsWith(WORKERS_FILENAME)) continue;
      if (!pairs.has(p.dir)) pairs.set(p.dir, { ...p, files: [] });
      pairs.get(p.dir).files.push({ path: f, name: p.name });
    }
    if (!pairs.size) return new Set();
    const sync = await import('./sync.js');
    const key = `${sync.syncGitFingerprint()}|${getDomainsDir()}|${[...pairs.values()].flatMap((p) => p.files.map((x) => x.path)).sort().join('\n')}`;
    if (_kept.view === view && _kept.key === key) return _kept.value;
    const value = compare(view, [...pairs.values()], sync).catch(() => new Set());
    _kept = { view, key, value };
    return value;
  } catch { return new Set(); }
}

async function compare(view, pairs, sync) {
  const out = new Set();
  const readable = [];
  for (const p of pairs) {
    const localAbs = path.join(getDomainsDir(), p.domain, 'state', ...p.rel.split('/'), 'current.md');
    const r = await laneResolveRead(p.domain, `${p.rel}/current.md`, localAbs, view.own, { view });
    if (r.via === 'lane' && r.abs && !r.hidden) readable.push(p);
  }
  if (!readable.length) return out;
  const want = [...new Set(readable.flatMap((p) => [`${p.dir}/journal.jsonl`, ...p.files.map((f) => f.path)]))];
  const github = await sync.readOriginFiles(want);
  for (const p of readable) {
    try {
      const here = async (name) => lf(await readFile(path.join(view.cacheRoot, p.machine, ...p.dir.split('/'), name)));
      const journal = github.get(`${p.dir}/journal.jsonl`);
      if (!journal) continue;
      const goes = journalContinues(lf(journal), await here('journal.jsonl'));
      if (!goes) continue;
      await here('current.md');                       // the handoff itself must be here
      let all = true;
      for (const f of p.files) {
        if (f.name === 'journal.jsonl') continue;
        const there = github.get(f.path);
        if (!there) { all = false; break; }           // removed there, or not readable: Backup decides
        const mine = await here(f.name);              // missing here: throws, the need stays
        if (goes !== 'more' && mine !== lf(there)) { all = false; break; }
      }
      if (all) for (const f of p.files) out.add(f.path);
    } catch { /* the need stays */ }
  }
  return out;
}
