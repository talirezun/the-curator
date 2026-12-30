/**
 * src/brain/start-record.js — v4.26.0: the record of "Yes, start" in a
 * project's `project.json`, key `started`: READ and MERGED here, never written.
 *
 *   { v:1, version, state:'on', hash, by, at, run, list }     a start that a person pressed
 *   { v:1, version, state:'off', hash, by, at, run }          after Undo
 *   { v:1, version, state:'conflict', of:[{hash,by,at,state}] }   made only by the merge below
 *
 * Pure: no I/O, no clock, nothing on stdout. Reachable from `mcp/`, so NO
 * function that writes a record may ever stand here (scripts/test-start-merge.js):
 * the writers are the app's own press and its Undo.
 *
 * IN FORCE = state `on`, the list is one this version reads, its hash is the
 * record's, and `by` is a computer. Anything else is not, and is never guessed.
 *
 * THE MERGE never asks which side is "ours", so both computers come to the same.
 * A missing key never deletes a record; the higher version wins; two different
 * records of one version are a `conflict`, and neither is in force.
 */
import { canonical, listHash, readList } from './start-list.js';
import { isAgent } from './spec.js';
import { isCloudPlace } from './cloud-brain.js';

const RECORD_FORMAT = 1;
const MAX_OF = 4;
const HASH_RE = /^[0-9a-f]{64}$/;
const RUN_RE = /^[a-z0-9][a-z0-9._-]{0,79}$/i;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const hashOf = (v) => (typeof v === 'string' && HASH_RE.test(v) ? v : null);
const timeOf = (v) => (typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v)) ? v : null);
/** A computer's folder name, as the second half of `<scope>/<machine>`: always small letters. A phone's place is none, however it is written. */
const computerOf = (v) => (typeof v === 'string' && !v.includes('/') && isAgent(`x/${v}`) && v === v.toLowerCase() && !isCloudPlace(v) ? v : null);

const EMPTY = Object.freeze({ version: 0, hash: null, by: null, at: null, run: null, list: null, of: [] });
const entryOf = (r) => ({ hash: hashOf(r.hash), by: computerOf(r.by), at: timeOf(r.at), state: r.state });

/** The stored value → what it says. Never throws. `list` only when the record is in force. */
export function normaliseStarted(raw) {
  if (raw === undefined) return { state: 'none', ...EMPTY };
  const broken = { state: 'broken', ...EMPTY };
  if (!isObj(raw)) return broken;
  const version = Number.isSafeInteger(raw.version) && raw.version >= 1 ? raw.version : 0;
  if (Number.isInteger(raw.v) && raw.v > RECORD_FORMAT) return { state: 'newer', ...EMPTY, version };
  if (raw.v !== RECORD_FORMAT || !version) return broken;
  if (raw.state === 'conflict') {
    const of = (Array.isArray(raw.of) ? raw.of : []).filter((r) => isObj(r) && (r.state === 'on' || r.state === 'off')).slice(0, MAX_OF).map(entryOf);
    return { state: 'conflict', ...EMPTY, version, of };
  }
  const { hash, by, at } = entryOf(raw);
  const said = { ...EMPTY, version, hash, by, at, run: typeof raw.run === 'string' && RUN_RE.test(raw.run) ? raw.run : null };
  // An Undo with a damaged field is still an Undo: called broken, it would lose to the start it ended.
  if (raw.state === 'off') return { state: 'off', ...said };
  if (raw.state !== 'on' || !hash || !by) return broken;
  const read = readList(raw.list);
  return read.ok && listHash(read.list) === hash ? { state: 'on', ...said, list: read.list } : broken;
}

/**
 * Who the accepted list names, each as `<harness>/<the computer that started it>`; [] unless in force.
 * One row per agent: who plans and builds too is there once, as `plans`.
 */
export function namedAgents(raw) {
  const r = normaliseStarted(raw);
  if (r.state !== 'on') return [];
  const out = new Map();
  for (const [role, ids] of [['plans', [r.list.plans]], ['builds', r.list.builds], ['checks', r.list.checks]]) {
    for (const id of ids) if (!out.has(id)) out.set(id, { agent: `${id}/${r.by}`, scope: id, machine: r.by, harness: id, role });
  }
  return [...out.values()];
}

/** The smaller text of two: a choice that does not depend on the order. */
const smaller = (x, y) => {
  const [a, b] = [x, y].map((v) => canonical(v) + '\n' + JSON.stringify(v));
  return a <= b ? 0 : 1;
};

/** → { value, side }: side 0 or 1 when ONE side's record was taken because of what it is, else null. */
function decide(o, t) {
  if (o === undefined || t === undefined) return o === t ? { value: undefined, side: null } : o === undefined ? { value: t, side: 1 } : { value: o, side: 0 };
  const raw = [o, t];
  const take = (side) => ({ value: raw[side], side });
  if (canonical(o) === canonical(t)) return { value: raw[smaller(o, t)], side: null };
  const n = raw.map(normaliseStarted);
  const higher = () => (n[0].version === n[1].version ? null : take(n[0].version > n[1].version ? 0 : 1));
  // A later app's record is kept whole; what it means is not for this version to say.
  const newer = n.map((x) => x.state === 'newer');
  if (newer[0] !== newer[1]) return take(newer[0] ? 0 : 1);
  if (newer[0]) return higher() || take(smaller(o, t));
  const broken = n.map((x) => x.state === 'broken');
  if (broken[0] !== broken[1]) return take(broken[0] ? 1 : 0);
  if (broken[0]) return take(smaller(o, t));
  const won = higher();
  if (won) return won;
  // Undo on both computers after a conflict: nothing is in force on either side, so there is nothing to disagree about.
  // As a conflict it could never end: each has pressed the Undo it is asked for.
  if (n[0].state === 'off' && n[1].state === 'off') {
    const at = n.map((x) => Date.parse(x.at || '') || 0);
    return take(at[0] === at[1] ? smaller(o, t) : at[0] > at[1] ? 0 : 1);
  }
  const all = new Map();
  for (const x of n) for (const e of x.state === 'conflict' ? x.of : [entryOf(x)]) all.set(canonical(e), e);
  const of = [...all.keys()].sort().slice(0, MAX_OF).map((k) => all.get(k));
  return { value: { v: RECORD_FORMAT, version: n[0].version, state: 'conflict', of }, side: null };
}

/** Two computers' records → the one both keep, or undefined. The version both had is not needed: a record is only replaced by a higher one. */
export function mergeStarted(_base, ours, theirs) {
  return decide(ours, theirs).value;
}

/** Is this record two starts that disagree? */
const isConflict = (raw) => normaliseStarted(raw).state === 'conflict';

function parse(buf) {
  try { const v = JSON.parse(Buffer.isBuffer(buf) ? buf.toString('utf8') : String(buf ?? '')); return isObj(v) ? v : null; } catch { return null; }
}
const text = (v) => (v === undefined ? '' : canonical(v));
const orchVersion = (o) => (isObj(o) ? (Number.isInteger(o.version) ? o.version : 0) : -1);

/**
 * project.json, the LAST step of its merge: `merged` is what the steps before made of it (sync-records.js). Buffers in, a
 * Buffer out. Neither side holds a record: `merged` itself, not one byte touched.
 *
 * `orchestration` goes with the record that was taken, when both sides changed it: who plans, and what was started, are
 * one press. The higher version of it, on a tie the one beside the record; in a conflict no record was taken, and a tie
 * goes to the same one on both computers.
 */
export function mergeStartedFile(base, ours, theirs, merged) {
  const O = parse(ours); const T = parse(theirs);
  if ((O || {}).started === undefined && (T || {}).started === undefined) return merged;
  const M = parse(merged);
  if (!M) return merged;
  const { value, side } = decide((O || {}).started, (T || {}).started);
  const out = { ...M, started: value };
  if (O && T && (side !== null || isConflict(value))) {
    const was = text((parse(base) || {}).orchestration);
    const both = [O.orchestration, T.orchestration];
    if (both.every((x) => text(x) !== was) && text(both[0]) !== text(both[1])) {
      const v = both.map(orchVersion);
      out.orchestration = both[v[0] === v[1] ? side ?? smaller(both[0], both[1]) : v[0] > v[1] ? 0 : 1];
    }
  }
  return JSON.stringify(out) === JSON.stringify(M) ? merged : Buffer.from(`${JSON.stringify(out, null, 2)}\n`, 'utf8');
}
