/**
 * Setup installer — the JSON writer (`json-merge`). A thin wrapper over
 * `src/brain/mcp-install.js`, whose rules 1–8 are kept unchanged (read its
 * header): only `doc[key]["my-curator"]` changes; the structural check runs
 * in the planner AND again on the current bytes immediately before the
 * backup; refuse what cannot be read exactly (symlink, invalid JSON, JSONC,
 * duplicate key, a number JSON cannot hold, read-only on Windows); backup
 * first; compare-and-swap; idempotent; mode kept, a new file 0600; BOM and
 * CRLF kept.
 *
 * What differs from the Settings installer: the target comes from the
 * verified location table (`plan.js`) instead of `targetsFor`, and the backup
 * goes into this run's folder in user data, never beside the file.
 *
 * The codes `corrupt` and `lossy_number` of mcp-install.js are said here as
 * the contract's `invalid_json` and `number_precision`.
 */
import {
  readTarget, ourEntryIn, entryMatches, entryToWrite, nextDocument, structureOk, serialise, detectFormat,
  withLaunchEnv, entryLaunchMissing, isReadOnlyMode,
} from '../mcp-install.js';
import { adapterFor, mcpEntryFor } from '../harness-adapters.js';
import { ABSENT, replaceFile } from './common.js';
import { removePropText } from './opencode-write.js';

const CODE = { corrupt: 'invalid_json', lossy_number: 'number_precision' };
export const jsonReason = (r) => CODE[r] || r;

/** Harnesses whose MCP file the JSON writer may merge (strict JSON, `mcpServers`). */
export const JSON_MERGE_IDS = Object.freeze(['claude-desktop', 'cursor', 'antigravity']);

function readJson(file, key, io, platform) {
  const r = readTarget(file, key, io, false);
  if (platform === 'win32' && r.state === 'ok' && r.exists && isReadOnlyMode(r.mode)) return { ...r, state: 'cant-read', reason: 'read_only' };
  return r;
}

/**
 * Plan one JSON merge. `createAllowed` is true only when the harness was
 * found on this computer (a harness that is not here gets no new file).
 * Returns a partial item: `{action, reason?, basis, _next, _entry, _key, kept, diff}`.
 */
export function planJsonMerge({ harness, file, launch, io, platform, createAllowed }) {
  const m = adapterFor(harness)?.mcpConfig;
  if (!m || m.format !== 'json' || m.shape !== 'mcpServers' || m.jsonc === true || !JSON_MERGE_IDS.includes(harness)) {
    return { action: 'refuse', reason: 'no_writer' };
  }
  const key = m.key;
  const read = readJson(file, key, io, platform);
  if (read.state === 'cant-read') return { action: 'refuse', reason: jsonReason(read.reason), basis: read.sha };
  const mcp = withLaunchEnv(mcpEntryFor(harness, launch), launch, harness);
  if (!mcp.ok) return { action: 'refuse', reason: mcp.reason || 'no_writer', basis: read.sha };
  const planned = mcp.entry;
  const doc = read.state === 'ok' ? read.doc : null;
  const ours = doc ? ourEntryIn(doc, key) : undefined;
  const launchGone = ours === undefined ? [] : entryLaunchMissing(ours);
  if (ours !== undefined && !launchGone.length && entryMatches(ours, planned, m.requiresType)) {
    return { action: 'none', basis: read.sha };
  }
  if (read.state === 'missing' && !createAllowed) return { action: 'refuse', reason: 'not_detected', basis: ABSENT };
  const { entry, kept } = entryToWrite(ours, planned);
  const before = doc || {};
  const next = nextDocument(before, key, entry);
  if (!structureOk(before, next, key, entry)) return { action: 'refuse', reason: 'structure_changed', basis: read.sha };
  const fmt = read.fmt || detectFormat('');
  return {
    action: ours === undefined ? 'add' : 'update',
    basis: read.sha,
    kept,
    // The planned entry only: a kept key's VALUE (an env may hold a secret)
    // is never echoed; its NAME is in `kept`.
    diff: { before: ours === undefined ? null : '(the current my-curator entry)', after: JSON.stringify(planned, null, 2) },
    _next: Buffer.from(serialise(next, fmt), 'utf8'),
    _entry: entry,
    _key: key,
    _create: read.state === 'missing',
  };
}

/** Execute one planned JSON merge through the shared write (backup → CAS → replace). */
export function execJsonMerge(item, ctx) {
  const key = item._key;
  return replaceFile(item, item._next, (cur) => {
    // The structural check again, on the bytes about to be replaced.
    const read = readJson(item.file, key, ctx.io, ctx.platform);
    if (read.state === 'cant-read') return { reason: jsonReason(read.reason) };
    if (read.sha !== cur.sha) return { reason: 'config_changed' };
    const before = read.state === 'ok' ? read.doc : {};
    let next;
    try { next = JSON.parse(item._next.toString('utf8').replace(/^﻿/, '')); } catch { next = null; }
    if (!next || !structureOk(before, next, key, item._entry)) return { reason: 'structure_changed' };
    return null;
  }, { ...ctx, newMode: 0o600 });
}

/** Our entry in a JSON MCP file, read exactly, or `{state}` for a vendor post-check. */
export function readJsonEntry(file, key, io, platform) {
  const r = readJson(file, key, io, platform);
  if (r.state !== 'ok') return { state: r.state, reason: r.reason ? jsonReason(r.reason) : undefined, sha: r.sha };
  return { state: 'ok', sha: r.sha, entry: ourEntryIn(r.doc, key) };
}

// ─────────────────────────────────────────────────────────────────────────
// v4.18.0 (P8b): Remove from this computer — Connect's reverse, the same writer
// ─────────────────────────────────────────────────────────────────────────

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Our entry for a preview, an env VALUE never echoed (a secret may sit there; its NAME is shown). */
export function maskedEntry(entry) {
  if (!isObj(entry)) return entry;
  const out = { ...entry };
  for (const k of ['env', 'environment']) {
    if (isObj(out[k])) out[k] = Object.fromEntries(Object.keys(out[k]).map((n) => [n, '…']));
  }
  return out;
}

/** Our entry as the preview's lines: one key per line, each value compact (`"args": ["…"]`). */
export function entryLines(entry, name = 'my-curator') {
  if (!isObj(entry)) return `${JSON.stringify(name)}: ${JSON.stringify(entry)}`;
  const keys = Object.keys(entry);
  return [`${JSON.stringify(name)}: {`, ...keys.map((k, i) => `${JSON.stringify(k)}: ${JSON.stringify(entry[k])}${i < keys.length - 1 ? ',' : ''}`), '}'].join('\n');
}

/** The other server names in a JSON servers map (names only). */
export function otherServerNames(doc, key) {
  const s = isObj(doc) ? doc[key] : undefined;
  return isObj(s) ? Object.keys(s).filter((n) => n !== 'my-curator') : [];
}

/**
 * Plan taking our entry OUT of a JSON MCP file (the Claude app, Antigravity's
 * file when no vetted `agy` is here). Only `doc[key]["my-curator"]` is
 * deleted; the map itself is KEPT even when it is left empty (only our key
 * changes). The structural check is the same one Connect uses (`structureOk`
 * with entry null). → partial item `{action: 'remove'|'none'|'refuse', …}`.
 */
export function planJsonRemove({ harness, file, io, platform }) {
  const m = adapterFor(harness)?.mcpConfig;
  if (!m || m.format !== 'json' || m.shape !== 'mcpServers' || m.jsonc === true || !JSON_MERGE_IDS.includes(harness)) {
    return { action: 'refuse', reason: 'no_writer' };
  }
  const key = m.key;
  const read = readJson(file, key, io, platform);
  if (read.state === 'cant-read') return { action: 'refuse', reason: jsonReason(read.reason), basis: read.sha };
  if (read.state === 'missing') return { action: 'none', basis: ABSENT };
  const ours = ourEntryIn(read.doc, key);
  if (ours === undefined) return { action: 'none', basis: read.sha };
  const next = nextDocument(read.doc, key, null);
  if (!structureOk(read.doc, next, key, null)) return { action: 'refuse', reason: 'structure_changed', basis: read.sha };
  return {
    action: 'remove',
    basis: read.sha,
    others: otherServerNames(read.doc, key),
    removedText: entryLines(maskedEntry(ours)),
    _next: removeBytes(read, key, next),
    _key: key,
  };
}

const canonJson = (v) => (Array.isArray(v) ? v.map(canonJson) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonJson(v[k])])) : v);
/**
 * The bytes after taking our key out (audit m4): ONLY our key's span is cut
 * from the file's own text (its BOM, line endings, tabs and every other
 * server's formatting kept byte for byte), proven by parsing the result back
 * to exactly the intended document. Should that cut not be provable, the old
 * value-exact re-serialisation is the fallback (never a different document).
 */
function removeBytes(read, key, next) {
  const fallback = Buffer.from(serialise(next, read.fmt || detectFormat('')), 'utf8');
  if (!Buffer.isBuffer(read.bytes)) return fallback;
  const bom = read.bytes.length >= 3 && read.bytes[0] === 0xef && read.bytes[1] === 0xbb && read.bytes[2] === 0xbf;
  const text = (bom ? read.bytes.subarray(3) : read.bytes).toString('utf8');
  const cut = removePropText(text, key, 'my-curator');
  if (cut === null) return fallback;
  let parsed;
  try { parsed = JSON.parse(cut); } catch { return fallback; }
  if (JSON.stringify(canonJson(parsed)) !== JSON.stringify(canonJson(next))) return fallback;
  const body = Buffer.from(cut, 'utf8');
  return bom ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), body]) : body;
}

/** Execute a planned JSON remove through the shared write (backup → CAS → replace → read back). */
export function execJsonRemove(item, ctx) {
  const key = item._key;
  return replaceFile(item, item._next, (cur) => {
    const read = readJson(item.file, key, ctx.io, ctx.platform);
    if (read.state !== 'ok') return { reason: read.state === 'missing' ? 'config_changed' : jsonReason(read.reason) };
    if (read.sha !== cur.sha) return { reason: 'config_changed' };
    let next;
    try { next = JSON.parse(item._next.toString('utf8').replace(/^﻿/, '')); } catch { next = null; }
    if (!next || !structureOk(read.doc, next, key, null)) return { reason: 'structure_changed' };
    return null;
  }, { ...ctx, newMode: 0o600 });
}
