/**
 * src/brain/constellation-cache.js — the map beside Ask (Constellation,
 * 2026-12-05): one layout file per domain under paths.js getConstellationDir()
 * (`<user data>/.constellation/<domain>.json`).
 *
 * NEVER under `domains/` (Personal Sync's work-tree) and never synced: positions
 * are a fact this computer worked out. Written atomically (writeFileAtomic:
 * temp file + rename), so a reader sees the old file or the new one, never half.
 * Written ONLY by the background job (constellation-jobs.js); the routes only
 * read. A file that does not parse, names another domain or another layout
 * version is treated as absent (the job writes a fresh one).
 *
 * File shape (version 1):
 *   { version, domain, key, basisKey, kind: 'full'|'placed', updatedAt, count,
 *     nodes: [{ path, title, kind, degree, linksIn, hub, x, y, z }], edges: [[i, j]] }
 * `linksIn` (integration, 2026-12-05) is optional on read: a file written
 * before it read as usable, the Map then says no "linked from N pages".
 * `key` is the graph key (constellation-graph.js graphKey) the positions belong
 * to; `basisKey` the key of the last FULL layout they descend from.
 *
 * Never writes to stdout.
 */
import { readFile, mkdir, rm } from 'fs/promises';
import path from 'path';
import { createHash } from 'crypto';
import { getConstellationDir } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';
import { LAYOUT_VERSION } from './constellation-graph.js';

/** The file name for a domain: the name itself when it is plainly safe, else a hash. */
export function cacheFileName(domain) {
  const d = String(domain);
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(d) && !d.endsWith('.')) return d + '.json';
  return 'd-' + createHash('sha256').update(d).digest('hex').slice(0, 16) + '.json';
}

export function cacheFilePath(domain) {
  return path.join(getConstellationDir(), cacheFileName(domain));
}

function validNode(n) {
  return n && typeof n.path === 'string' && typeof n.title === 'string' && typeof n.kind === 'string'
    && Number.isInteger(n.degree) && typeof n.hub === 'boolean'
    && (n.linksIn === undefined || (Number.isInteger(n.linksIn) && n.linksIn >= 0))
    && [n.x, n.y, n.z].every((v) => Number.isFinite(v) && Math.abs(v) <= 1);
}

/** The cached layout for `domain`, or null when absent or unusable. Never throws. */
export async function readLayoutCache(domain) {
  let raw;
  try { raw = await readFile(cacheFilePath(domain), 'utf8'); } catch { return null; }
  let v;
  try { v = JSON.parse(raw); } catch { return null; }
  if (!v || typeof v !== 'object' || v.version !== LAYOUT_VERSION || v.domain !== domain) return null;
  if (typeof v.key !== 'string' || !Array.isArray(v.nodes) || !Array.isArray(v.edges)) return null;
  if (!v.nodes.every(validNode)) return null;
  const n = v.nodes.length;
  if (!v.edges.every((e) => Array.isArray(e) && e.length === 2 && Number.isInteger(e[0]) && Number.isInteger(e[1])
    && e[0] >= 0 && e[1] >= 0 && e[0] < n && e[1] < n)) return null;
  return v;
}

/**
 * Build the file body from a graph and positions (3n, normalized).
 * kind: 'full' | 'placed'; basisKey: the full layout's key.
 */
export function layoutRecord(domain, graph, positions, { kind, basisKey, now = new Date() } = {}) {
  const nodes = graph.nodes.map((n, i) => ({
    path: n.path, title: n.title, kind: n.kind, degree: graph.degree[i],
    ...(Array.isArray(graph.linksIn) ? { linksIn: graph.linksIn[i] } : {}), hub: graph.hub[i],
    x: positions[3 * i], y: positions[3 * i + 1], z: positions[3 * i + 2],
  }));
  return {
    version: LAYOUT_VERSION, domain, key: graph.key, basisKey: basisKey || graph.key,
    kind: kind === 'placed' ? 'placed' : 'full', updatedAt: now.toISOString(),
    count: nodes.length, nodes, edges: graph.edges.map(([i, j]) => [i, j]),
  };
}

/** Write a layout record atomically. Creates the directory on first use. */
export async function writeLayoutCache(domain, record) {
  if (!record || record.domain !== domain) throw new Error('layout record does not name this domain');
  const dir = getConstellationDir();
  await mkdir(dir, { recursive: true });
  await writeFileAtomic(cacheFilePath(domain), JSON.stringify(record));
}

/** Remove a domain's cached layout (tests and "Re-arrange"). Never throws. */
export async function removeLayoutCache(domain) {
  try { await rm(cacheFilePath(domain), { force: true }); } catch { /* absent */ }
}
