/**
 * src/brain/detail-lookup.js — the look-up of a detail as text (v4.22.0).
 *
 * The look-up itself is PURE and lives in ../public/next/shared/detail-lookup.js,
 * because the browser marks a cited line with the same code (the pattern of
 * hard-data.js and ai-jobs.js). This file re-exports it for the server and the
 * MCP and adds the one thing that needs the disk: the kept texts of a domain's
 * sources (source-text.js), so a detail no page carries is still found, named by
 * its summary. The phone imports the pure file only: kept text is not in its index.
 *
 * Reachable from mcp/: never writes to stdout.
 */
import { foldText, lookUp } from '../public/next/shared/detail-lookup.js';
import * as sourceText from './source-text.js';
import { registerIdleCache } from './idle-caches.js';

export { foldText, questionTerms, lookUp, excerptFor, blockFor, extractDetails, detailsMissingFrom, LOOK_LINE_MAX } from '../public/next/shared/detail-lookup.js';

// The kept texts already read, by domain and name, until their stamp changes;
// released with the app's other wiki-sized caches when nobody asks. A text beyond
// KEPT_CACHE_CHARS in all is read each time instead of held (one text can be 20 MB).
const KEPT_CACHE_CHARS = 40_000_000;
let source = sourceText;
/** Test seam: another { listKeptTexts, readKeptText }; null puts the real one back. */
export function __setKeptSource(x) { source = x || sourceText; KEPT.clear(); }
const KEPT = new Map();   // `${domain}\n${name}` → { stamp, content, lower }
const touch = registerIdleCache('kept-texts', { size: () => KEPT.size, clear: () => KEPT.clear() });

/**
 * A domain's kept texts as pages of the look-up: [{ path: summaryPath, content,
 * lower, original: true }], a source kept twice (it changed) twice, newest first. Never throws: a kept text that cannot be
 * read is left out (the summary still answers).
 */
export async function keptPages(domain) {
  let list = [];
  try { list = await source.listKeptTexts(domain); } catch { return []; }
  if (!Array.isArray(list) || !list.length) return [];
  touch();
  const live = new Set();
  const out = [];
  for (const k of list) {
    if (!k || typeof k.name !== 'string' || typeof k.summaryPath !== 'string') continue;
    const key = `${domain}\n${k.name}`;
    live.add(key);
    let had = KEPT.get(key);
    if (!had || had.stamp !== k.stamp) {
      let content = null;
      try { content = await source.readKeptText(domain, k.name); } catch { content = null; }
      if (typeof content !== 'string') { KEPT.delete(key); continue; }
      had = { stamp: k.stamp, content, lower: foldText(content) };
      let held = content.length;
      for (const x of KEPT.values()) held += x.content.length;
      if (held <= KEPT_CACHE_CHARS) KEPT.set(key, had);
    }
    out.push({ path: k.summaryPath, content: had.content, lower: had.lower, original: true });
  }
  for (const key of KEPT.keys()) if (key.startsWith(`${domain}\n`) && !live.has(key)) KEPT.delete(key);
  return out;
}

export const EXACT_LINES_MAX = 5;
const FOLDED = new WeakMap();   // a graph node → its folded text; gone with the graph
/**
 * What search_wiki adds for a query that asks for a detail: the same lines, in
 * the same order, as Ask hands its answer, over EVERY page and the kept text of the
 * sources: { lines: [{ path, line, from_the_original? }], more, absent }. `nodes`: the graph's.
 */
export async function exactLines(domain, query, nodes) {
  const pages = [];
  for (const n of nodes) {
    if (!FOLDED.has(n)) FOLDED.set(n, foldText(n.body));
    pages.push({ path: n.path, content: n.body, lower: FOLDED.get(n), also: n.frontmatter ? JSON.stringify(n.frontmatter) : '' });
  }
  const { hits, more, absent } = lookUp([...pages, ...await keptPages(domain)], query, { max: EXACT_LINES_MAX, perPage: 1 });
  return { lines: hits.map((h) => ({ path: h.path, line: h.line, ...(h.original ? { from_the_original: true } : {}) })), more, absent };
}

/** The newest kept text of one summary, or null. */
export async function keptTextOf(domain, summaryPath) {
  let list = [];
  try { list = await source.listKeptTexts(domain); } catch { return null; }
  const k = (Array.isArray(list) ? list : []).find((x) => x && x.summaryPath === summaryPath);
  if (!k) return null;
  let text = null;
  try { text = await source.readKeptText(domain, k.name); } catch { text = null; }
  return typeof text === 'string' ? text : null;
}
