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
