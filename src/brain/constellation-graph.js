/**
 * src/brain/constellation-graph.js — the map beside Ask (Constellation,
 * 2026-12-05): one domain's pages and links as a graph, plus the same-name
 * bridges between domains.
 *
 * ── ONE WIKILINK RULE ───────────────────────────────────────────────────────
 * The graph is read from the reader's own link index (wiki-read.js
 * `readWikiLinkIndex`): the SAME cached read, the same `[[link]]` regex and the
 * same "does this link reach that page" rule as the reader's backlinks
 * (`linkPointsToPage`), the Domain page's "linked from N pages"
 * (`wikiPageStats`) and Health's broken-link scan:
 *   [[folder/slug…]]  reaches `folder/slug.md` (the first two segments), exactly;
 *   [[slug]]          reaches `entities/slug.md` AND `concepts/slug.md`, never a
 *                     summary;
 *   a link target is a depth-1 `.md` file in entities/, concepts/ or summaries/;
 *   a link SOURCE is any page in the index (nested and stray files included).
 * So a line on the map is exactly a backlink the reader shows, and never a link
 * Health calls broken. mcp/graph.js resolves links more loosely (hyphen and
 * article variants) for the agents' tools and was deliberately NOT chosen: the
 * map opens pages in the reader, and the two must agree. sharedbrain-delta's
 * `extractWikilinks` is a contribution filter, not a resolver.
 * scripts/test-constellation-graph.js proves the directed edge set equal to
 * getBacklinks() for every page of the demo workspace, byte for byte.
 *
 * Read-only. Never writes to stdout (reachable modules must stay MCP-safe).
 */
import { createHash } from 'crypto';
import { readWikiLinkIndex } from './wiki-read.js';
import { listDomains } from './files.js';

export const LAYOUT_VERSION = 1;
export const HUB_MIN_DEGREE = 30;
export const HUB_P99_FACTOR = 1.4;

const FOLDER_KIND = Object.freeze({ entities: 'entity', concepts: 'concept', summaries: 'summary' });
const CANONICAL = new Set(Object.keys(FOLDER_KIND));

/** UTF-16 code-unit order — never localeCompare (stable on every computer). */
export function compareCodeUnits(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Forward-slash relative path, whatever the platform's separator. */
function slashPath(p) {
  return String(p).split('\\').join('/');
}

function kindOf(relPath) {
  const parts = relPath.split('/');
  return parts.length >= 2 && CANONICAL.has(parts[0]) ? FOLDER_KIND[parts[0]] : 'other';
}

/** Basename without a `.md` extension in any case — wiki-read.js slugOf's rule. */
function slugOf(relPath) {
  const base = relPath.split('/').pop();
  return /\.md$/i.test(base) ? base.slice(0, -3) : base;
}

/** wiki-read.js isResolvableTargetPath's rule, on a forward-slash path. */
function isTarget(relPath) {
  const parts = relPath.split('/');
  return parts.length === 2 && CANONICAL.has(parts[0]) && /\.md$/i.test(parts[1]);
}

/**
 * The hub threshold: max(30, 1.4 × the 99th-percentile degree), nearest rank.
 * A page at or above it is a hub (linked from many pages).
 */
export function hubThreshold(degrees) {
  const n = degrees.length;
  if (!n) return HUB_MIN_DEGREE;
  const sorted = Array.from(degrees).sort((a, b) => a - b);
  const p99 = sorted[Math.max(0, Math.ceil(0.99 * n) - 1)];
  return Math.max(HUB_MIN_DEGREE, HUB_P99_FACTOR * p99);
}

/**
 * PURE: the graph from a link index's entries.
 *   nodes   [{ path, title, kind, slug }] sorted by path (code units)
 *   links   directed [[source, target]] — the reader's backlinks, self excluded
 *   edges   undirected [[i, j]] with i < j, sorted, unique
 *   degree  distinct neighbours per node (either direction); hub per node
 *   linksIn distinct OTHER pages whose link reaches this page — the reader's
 *           backlinks count, = wikiPageStats().linksIn (the Domain page's and
 *           the Map's "linked from N pages"; `degree` is NOT that number)
 */
export function graphFromEntries(entries) {
  const byPath = new Map();
  for (const e of entries || []) {
    if (!e || typeof e.relPath !== 'string') continue;
    const p = slashPath(e.relPath);
    if (byPath.has(p)) continue;
    byPath.set(p, e);
  }
  const paths = [...byPath.keys()].sort(compareCodeUnits);
  const index = new Map(paths.map((p, i) => [p, i]));
  const nodes = paths.map((p) => {
    const e = byPath.get(p);
    const slug = slugOf(p);
    return { path: p, title: typeof e.title === 'string' && e.title ? e.title : slug, kind: kindOf(p), slug };
  });
  // Target map: `folder/slug` → node index, for link targets only.
  const targets = new Map();
  for (let i = 0; i < nodes.length; i++) {
    const p = nodes[i].path;
    if (isTarget(p)) targets.set(p.split('/')[0] + '/' + nodes[i].slug, i);
  }
  const directed = new Set();
  const links = [];
  const addLink = (s, t) => {
    if (t === undefined || s === t) return;
    const k = s * 4294967296 + t;
    if (directed.has(k)) return;
    directed.add(k);
    links.push([s, t]);
  };
  for (let s = 0; s < nodes.length; s++) {
    const e = byPath.get(nodes[s].path);
    const raws = Array.isArray(e.links) ? e.links : [];
    for (const raw of raws) {
      if (typeof raw !== 'string') continue;
      if (raw.includes('/')) {
        const parts = raw.split('/');
        addLink(s, targets.get(parts[0] + '/' + parts[1]));
      } else {
        addLink(s, targets.get('entities/' + raw));
        addLink(s, targets.get('concepts/' + raw));
      }
    }
  }
  links.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const undirected = new Set();
  const edges = [];
  for (const [s, t] of links) {
    const i = Math.min(s, t), j = Math.max(s, t);
    const k = i * 4294967296 + j;
    if (undirected.has(k)) continue;
    undirected.add(k);
    edges.push([i, j]);
  }
  edges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const degree = new Array(nodes.length).fill(0);
  for (const [i, j] of edges) { degree[i]++; degree[j]++; }
  const linksIn = new Array(nodes.length).fill(0);
  for (const [, t] of links) linksIn[t]++;
  const threshold = hubThreshold(degree);
  const hub = degree.map((d) => d >= threshold);
  return { nodes, links, edges, degree, linksIn, hub, hubThreshold: threshold };
}

/**
 * The cache key: sha256 of (layout version + sorted page list + edge list).
 * Changes when a page or a link changes, and not otherwise (titles and page
 * text do not move a node).
 */
export function graphKey(graph) {
  const h = createHash('sha256');
  h.update('constellation-layout\n' + LAYOUT_VERSION + '\n');
  for (const n of graph.nodes) h.update(n.path + '\n');
  h.update('\n');
  for (const [i, j] of graph.edges) h.update(i + ',' + j + '\n');
  return h.digest('hex');
}

// Derived graphs, by the identity of the link index object they came from: the
// index object is replaced exactly when wiki-read rebuilds it.
const derived = new WeakMap();

/**
 * One domain's graph (with `key`). Cheap when nothing changed: wiki-read's
 * signature check (a stat per file) and a WeakMap hit.
 */
export async function buildDomainGraph(domain) {
  const idx = await readWikiLinkIndex(domain);
  const hit = derived.get(idx);
  if (hit) return hit;
  const g = graphFromEntries(idx.entries);
  g.domain = domain;
  g.key = graphKey(g);
  derived.set(idx, g);
  return g;
}

/** The name two domains' pages share, for a bridge: the slug, NFC, lower case. */
export function bridgeName(slug) {
  return String(slug).normalize('NFC').toLowerCase();
}

/**
 * PURE: same-name bridges across domains. Only entity and concept pages that
 * are link targets take part; per name and per pair of domains ONE bridge, from
 * each domain's first such page by path. Never between two pages of one domain.
 * graphs: [{ domain, nodes }] → [{ title, a: 'dom:path', b: 'dom:path', name }]
 * sorted by name, then a, then b.
 */
export function bridgesFromGraphs(graphs) {
  const byName = new Map();   // name → Map(domain → node)
  const sorted = [...graphs].sort((x, y) => compareCodeUnits(x.domain, y.domain));
  for (const g of sorted) {
    for (const n of g.nodes) {
      if ((n.kind !== 'entity' && n.kind !== 'concept') || !isTarget(n.path)) continue;
      const name = bridgeName(n.slug);
      let m = byName.get(name);
      if (!m) byName.set(name, (m = new Map()));
      if (!m.has(g.domain)) m.set(g.domain, n);
    }
  }
  const out = [];
  for (const [name, m] of byName) {
    if (m.size < 2) continue;
    const ds = [...m.keys()];
    for (let x = 0; x < ds.length; x++) {
      for (let y = x + 1; y < ds.length; y++) {
        const na = m.get(ds[x]), nb = m.get(ds[y]);
        out.push({ name, title: na.title, a: ds[x] + ':' + na.path, b: ds[y] + ':' + nb.path });
      }
    }
  }
  out.sort((p, q) => compareCodeUnits(p.name, q.name) || compareCodeUnits(p.a, q.a) || compareCodeUnits(p.b, q.b));
  return out;
}

/** Every domain's graph, by name order. A domain that cannot be read is left out. */
export async function buildAllGraphs(domains) {
  const names = domains || await listDomains();
  const out = [];
  for (const d of [...names].sort(compareCodeUnits)) {
    try { out.push(await buildDomainGraph(d)); } catch { /* unreadable: not drawn */ }
  }
  return out;
}
