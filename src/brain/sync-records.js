/**
 * sync-records.js — how Personal Sync merges the app's RECORD files. Pure; no I/O.
 *
 * pull() merges with `-X theirs`, and that preference also decides a hunk BOTH
 * computers changed. Two computers that each append to the same file change the
 * same hunk (the end of the file), so `-X theirs` kept the other computer's line
 * and silently dropped this one's (reproduced with plain git, 2026-11-14). For
 * `.raw-manifest.jsonl` that meant a source read here was forgotten: the
 * same-model no-call rule and duplicate detection no longer knew it, and the next
 * re-ingest made a paid call.
 *
 * git's built-in `merge=union` was tried first and rejected on evidence (an
 * independent audit): union cannot express a deletion, so an undismissed Health
 * row came back; and it aligns identical lines, so two log.md entries that
 * listed the same pages collapsed into one heading with the other entry's pages
 * under it. Both are fixed by merging RECORDS rather than lines of text:
 *
 *   'lines'  each non-blank line is one record (JSONL). Manifest, Health
 *            dismissals, working-state journals, a person's answers to a team, and
 *            what became of the saves of Claude and ChatGPT (v4.25.0, cloud-ledger.js).
 *   'writes' `<domain>/.mcp-write-log.jsonl` (v4.26.0), where a backup carries it: one JSON line per write over the MCP, by
 *            the time in it, then its text. Both computers come to the same bytes, whichever merges.
 *   'project' project.json: key by key (v4.20.0): a setting only one computer
 *            changed keeps that change, one both changed keeps git's (theirs),
 *            `formerNames` is merged as a set, `notUsedHarnesses` agent by agent (v4.24.1); its `team` (a person's presses in a
 *            Team project) is decided by team-merge.js, and last of all `started` (v4.26.0) by start-record.js.
 *   'log'    each `## ` heading outside a code fence starts one entry block,
 *            kept whole. log.md.
 *   'handoffs' a day file of kept handoffs (v4.24.1, handoff-format.js): each save is one record. A side that
 *            DELETED the file holds no record, so its saves stay deleted and only what came after them remains;
 *            null when none does: the file goes.
 *
 * THE MERGE is three-way and counts records, so a line written twice stays
 * twice. Per record, with b/o/t its count in base/ours/theirs and d = o-b, e = t-b:
 *   both added (d>0, e>0)    b + max(d, e)   an identical append on both is kept once
 *   both removed (d<0, e<0)  b + min(d, e)
 *   otherwise                b + d + e        (never below 0)
 * The result ('writes' and 'handoffs' are put in the order of time) is OURS, byte for byte, with the occurrences that must go removed
 * (last first) and the ones that must be added appended in THEIRS' order. So an
 * addition on either side is never lost, a deletion on either side (an
 * undismiss, a prune) is respected, and nothing that did not change is rewritten.
 *
 * BYTES, NOT TEXT. Every input is a Buffer and is handled as latin1, which maps
 * each byte to one character and back exactly: a stray non-UTF-8 byte, a CRLF
 * line ending or trailing spaces come out as they went in. A record's identity
 * ignores a trailing CR, so the same line written LF on one computer and CRLF on
 * the other is one record.
 */

import { mergeProjectFile } from './team-merge.js';
import { mergeStarted, mergeStartedFile, normaliseStarted } from './start-record.js';
import { dayFileOf, splitDay } from './handoff-format.js';

const SAVES_RE = /^\.curator\/cloud-saves\/(?:kept\/)?[^/]+\.jsonl$/i;

/** The MCP's list of what it wrote into a domain (mcp/storage/local.js appendToWriteAudit: its one writer, and it only adds). */
export const WRITE_LOG = '.mcp-write-log.jsonl';

/** Which merge a synced path gets, or null. Wiki pages and index.md are never listed. */
export function recordKind(p) {
  if (typeof p !== 'string') return null;
  const s = p.split('/');
  if (s.some((x) => !x || x === '.' || x === '..')) return null;
  // v4.25.0: each has one writer, but a computer that is connected anew carries old copies of the others' too. A line that comes
  // back because there is no common base only shows a kept text again: a save with any line is never made a second time.
  if (SAVES_RE.test(p)) return 'lines';
  if (s.length === 3 && s[1] === 'wiki') {
    if (s[2] === '.raw-manifest.jsonl' || s[2] === '.health-dismissed.jsonl') return 'lines';
    if (s[2] === 'log.md') return 'log';
    return null;
  }
  if (s.length === 2 && s[1] === WRITE_LOG && !s[0].startsWith('.')) return 'writes';
  if (s.length >= 4 && s[1] === 'state' && s[s.length - 1] === 'journal.jsonl') return 'lines';
  if (dayFileOf(p)) return 'handoffs';
  // v4.19.0: a person's answers to a team, one file per computer of theirs,
  // beside the project's project.json (the domain's own project: `state/`).
  if ((s.length === 3 || s.length === 4) && s[1] === 'state' && /^team-answers\.[a-z0-9][a-z0-9._-]*\.jsonl$/i.test(s[s.length - 1])) return 'lines';
  if ((s.length === 3 || s.length === 4) && s[1] === 'state' && s[s.length - 1] === 'project.json') return 'project';
  return null;
}

const asText = (b) => (b == null ? '' : Buffer.isBuffer(b) ? b.toString('latin1') : Buffer.from(String(b), 'utf8').toString('latin1'));
/** Lines WITH their terminators, so joining them gives back the input exactly. */
const rawLines = (t) => t.match(/[^\n]*\n|[^\n]+$/g) || [];
const lineKey = (raw) => raw.replace(/\n$/, '').replace(/\r$/, '');

function counts(items) {
  const m = new Map();
  for (const i of items) if (i.key !== '') m.set(i.key, (m.get(i.key) || 0) + 1);
  return m;
}
function wanted(b, o, t) {
  const d = o - b;
  const e = t - b;
  const r = d > 0 && e > 0 ? b + Math.max(d, e) : d < 0 && e < 0 ? b + Math.min(d, e) : b + d + e;
  return Math.max(0, r);
}

/**
 * Items are { key, raw }; key '' is never counted, added or removed (blank lines,
 * a preamble). Returns the items of the result, in order.
 */
function mergeItems(base, ours, theirs) {
  const cb = counts(base);
  const co = counts(ours);
  const ct = counts(theirs);
  const target = new Map();
  for (const k of new Set([...cb.keys(), ...co.keys(), ...ct.keys()])) {
    target.set(k, wanted(cb.get(k) || 0, co.get(k) || 0, ct.get(k) || 0));
  }
  // Remove surplus occurrences from ours, last first.
  const drop = new Map();
  for (const [k, n] of co) if (n > target.get(k)) drop.set(k, n - target.get(k));
  const kept = [];
  for (let i = ours.length - 1; i >= 0; i--) {
    const it = ours[i];
    if (it.key !== '' && drop.get(it.key) > 0) { drop.set(it.key, drop.get(it.key) - 1); continue; }
    kept.push(it);
  }
  kept.reverse();
  // Add missing occurrences in theirs' order.
  const add = new Map();
  for (const [k, n] of target) { const have = co.get(k) || 0; if (n > have) add.set(k, n - have); }
  for (const it of theirs) {
    if (it.key !== '' && add.get(it.key) > 0) { add.set(it.key, add.get(it.key) - 1); kept.push(it); }
  }
  return kept;
}

/** Concatenate raw pieces, giving any piece that lacks one a line ending before the next. */
function join(pieces, eol) {
  // Asked of the last piece, never of the text so far: that made every line cost as much as the whole file.
  const out = []; let last = '\n';
  for (const p of pieces) {
    if (!p) continue;
    if (!last.endsWith('\n')) out.push(eol);
    out.push(p); last = p;
  }
  return out.join('');
}
const eolOf = (t) => (/\r\n/.test(t) ? '\r\n' : '\n');

const items = (t) => rawLines(t).map((raw) => ({ key: lineKey(raw).trim() ? lineKey(raw) : '', raw }));
export function mergeLineRecords(base, ours, theirs) {
  const o = asText(ours);
  const out = mergeItems(items(asText(base)), items(o), items(asText(theirs)));
  return Buffer.from(join(out.map((i) => i.raw), eolOf(o)), 'latin1');
}

/** By the time in each line, then its text. A line without a time that can be read (a half-written one) comes first, as it is. */
function byTime(list, eol) {
  const at = (key) => { try { const t = Date.parse(JSON.parse(key).ts); return Number.isFinite(t) ? t : -Infinity; } catch { return -Infinity; } };
  const l = list.filter((i) => i.key !== '').map((i) => ({ ...i, at: at(i.key) }));
  l.sort((x, y) => (x.at === y.at ? 0 : x.at < y.at ? -1 : 1) || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
  // Always with an ending: the MCP adds its next line right behind it.
  const out = join(l.map((i) => i.raw), eol);
  return Buffer.from(out && !out.endsWith('\n') ? out + eol : out, 'latin1');
}
export function mergeWrites(base, ours, theirs) {
  const o = asText(ours);
  return byTime(mergeItems(items(asText(base)), items(o), items(asText(theirs))), eolOf(o));
}
/** The file with the lines of a copy that lay beside it: each as often as the one that has it more often. Nothing new: the same bytes. */
export function joinWrites(file, copy) {
  if (holdsWrites(file, copy)) return file;
  const o = asText(file);
  return byTime(mergeItems([], items(o), items(asText(copy))), eolOf(o));
}
/** Does `file` hold every line of `copy`, as often? */
export function holdsWrites(file, copy) {
  const has = counts(items(asText(file)));
  return [...counts(items(asText(copy)))].every(([k, n]) => (has.get(k) || 0) >= n);
}

/** A log: the text before the first entry, then one block per `## ` heading outside a fence. */
function splitLog(t) {
  let fence = null;
  const pre = [];
  const blocks = [];
  let cur = null;
  for (const raw of rawLines(t)) {
    const line = lineKey(raw);
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
    }
    if (!fence && !f && /^## /.test(line)) { cur = [raw]; blocks.push(cur); continue; }
    (cur || pre).push(raw);
  }
  const keyOf = (raw) => raw.replace(/\r/g, '').replace(/\s+$/, '');
  const preRaw = pre.join('');
  return {
    pre: { key: keyOf(preRaw), raw: preRaw },
    blocks: blocks.map((b) => { const raw = b.join(''); return { key: keyOf(raw), raw }; }),
  };
}

export function mergeLogBlocks(base, ours, theirs) {
  const o0 = asText(ours);
  const b = splitLog(asText(base));
  const o = splitLog(o0);
  const t = splitLog(asText(theirs));
  // The header (rewritten on a domain rename) is one value: keep the side that changed it.
  const pre = o.pre.key === b.pre.key ? t.pre : o.pre;
  const blocks = mergeItems(b.blocks, o.blocks, t.blocks);
  return Buffer.from(join([pre.raw, ...blocks.map((x) => x.raw)], eolOf(o0)), 'latin1');
}

/**
 * A day file, three ways. A missing side (null) is a file without a save. The result does not ask which side is ours:
 * both computers come to the same bytes, in the order of time. → Buffer, or null: no save is left.
 */
export function mergeHandoffFile(base, ours, theirs) {
  // Never \s here: the text is read byte by byte, and the last byte of à, Š or an emoji (A0) counts as a space.
  const plain = (raw) => raw.replace(/\r/g, '').replace(/[ \t\n]+$/, '');
  // A save that stands twice in one file (its writer and a backup carried it over in the same instant) is one.
  const once = (l) => { const seen = new Set(); return l.filter((b) => !seen.has(b.key) && seen.add(b.key)); };
  const read = (x) => { const d = splitDay(asText(x)); return { pre: d.pre, blocks: once(d.blocks.map((b) => ({ key: plain(b.raw), raw: b.raw, at: b.at }))) }; };
  const b = read(base); const o = read(ours); const t = read(theirs);
  const blocks = mergeItems(b.blocks, o.blocks, t.blocks);
  // The words before the first save (the title, or a person's own): the side that changed them; both, the longer.
  const pres = [o, t].filter((x, i) => [ours, theirs][i] != null && plain(x.pre) !== plain(b.pre)).map((x) => x.pre);
  const edited = base != null && pres.length > 0;
  const pre = pres.length ? pres.sort((x, y) => y.length - x.length || (x < y ? -1 : 1))[0] : (ours != null ? o.pre : t.pre);
  if (!blocks.length && !edited) return null;
  blocks.sort((x, y) => x.at - y.at || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
  const end = (raw) => raw.replace(/[ \t\r\n]+$/, '') + '\n';
  return Buffer.from((plain(pre) ? end(pre) : '') + blocks.map((x) => '\n' + end(x.raw)).join(''), 'latin1');
}

/** Buffers in, a Buffer out. `base` is null when the two sides share no base; `committed` is git's own result. */
export function mergeRecordFile(kind, base, ours, theirs, committed) {
  if (kind === 'handoffs') return mergeHandoffFile(base, ours, theirs);
  if (kind === 'writes') return mergeWrites(base, ours, theirs);
  if (kind === 'project') return mergeProject(base, ours, theirs, committed);
  return kind === 'log' ? mergeLogBlocks(base, ours, theirs) : mergeLineRecords(base, ours, theirs);
}

const parseJson = (b) => { try { const v = JSON.parse(Buffer.isBuffer(b) ? b.toString('utf8') : String(b ?? '')); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/**
 * v4.24.1: `notUsedHarnesses`, agent by agent, so what two computers set of two agents both stays. Of one agent: what one
 * side changed; changed on both, "used" wins (nobody is put away against a press), and of two times the later. The
 * answer never depends on which computer merges.
 */
function mergeNotUsed(b, o, t) {
  const out = {};
  for (const id of [...new Set([...Object.keys(o), ...Object.keys(t)])].sort()) {
    const v = same(o[id], b[id]) ? t[id] : same(t[id], b[id]) || same(o[id], t[id]) ? o[id]
      : !o[id] || !t[id] ? undefined : String(o[id].since || '') > String(t[id].since || '') ? o[id] : t[id];
    if (v !== undefined) out[id] = v;
  }
  return Object.keys(out).length ? out : undefined;
}
const projectSteps = (base, ours, theirs, committed) => mergeStartedFile(base, ours, theirs, mergeProjectFile(base, ours, theirs, mergeProjectKeys(base, ours, theirs, committed)));
/**
 * project.json. Two starts that disagree (v4.26.0) are the one case in which two computers can each make this merge before
 * they meet, so there every setting, and the order of the keys, must not depend on which side is "ours": it is made both
 * ways, and one of the two is taken by its text.
 */
function mergeProject(base, ours, theirs, committed) {
  const O = parseJson(ours); const T = parseJson(theirs);
  if (!O || !T || normaliseStarted(mergeStarted(null, O.started, T.started)).state !== 'conflict') return projectSteps(base, ours, theirs, committed);
  const [x, y] = [projectSteps(base, ours, theirs, theirs), projectSteps(base, theirs, ours, ours)];
  return Buffer.compare(x, y) <= 0 ? x : y;
}
/**
 * project.json after a merge that stood stopped and was finished (v4.26.0): what a person set since, an Undo above all, is
 * put on top of what the two sides make together. `stood` is git's own text at the stop, or null when git cannot say it:
 * then a value that is also one of the sides' counts as git's, and any other as the person's.
 */
export function mergeProjectSince(base, ours, theirs, stood, committed) {
  const made = mergeProject(base, ours, theirs, stood || committed);
  const C = parseJson(committed);
  if (!C || (stood && stood.equals(committed))) return made;
  let was = stood && parseJson(stood) ? stood : null;
  if (!was) {
    const sides = [ours, theirs, base].map(parseJson).filter(Boolean);
    const guess = { ...parseJson(made) };
    for (const k of new Set([...Object.keys(guess), ...Object.keys(C)])) {
      if (!sides.some((s) => same(s[k], C[k]))) continue;
      if (C[k] === undefined) delete guess[k]; else guess[k] = C[k];
    }
    was = Buffer.from(JSON.stringify(guess));
  }
  return projectSteps(was, made, committed, committed);
}
/**
 * project.json, key by key (v4.20.0, AUDIT420-NORENAME N5): before, a reading
 * budget set on one computer and the knowledge domains on the other lost one
 * of the two. `team` is left to team-merge.js. A file that does not parse on
 * any side is left as git made it. Returns bytes for mergeProjectFile.
 */
export function mergeProjectKeys(base, ours, theirs, committed) {
  const B = parseJson(base) || {}; const O = parseJson(ours); const T = parseJson(theirs); const M = parseJson(committed);
  if (!O || !T || !M) return committed;
  const out = { ...M };
  for (const k of new Set([...Object.keys(O), ...Object.keys(T), ...Object.keys(B)])) {
    if (k === 'team') continue;
    let v;
    if (k === 'formerNames' && Array.isArray(O[k]) && Array.isArray(T[k])) {
      // A set: a name either side added stays, a name either side let go (a project made again under it) goes.
      const b = Array.isArray(B[k]) ? B[k] : [];
      const gone = new Set(b.filter((n) => !O[k].includes(n) || !T[k].includes(n)));
      v = [...new Set([...T[k], ...O[k]])].filter((n) => !gone.has(n));
    }
    else if (k === 'notUsedHarnesses') v = mergeNotUsed(...[B[k], O[k], T[k]].map((x) => (isMap(x) ? x : {})));
    else if (same(O[k], B[k])) v = T[k];
    else if (same(T[k], B[k])) v = O[k];
    else v = T[k];
    if (v === undefined) delete out[k]; else out[k] = v;
  }
  return same(out, M) ? committed : Buffer.from(`${JSON.stringify(out, null, 2)}\n`, 'utf8');
}
