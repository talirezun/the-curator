/**
 * The cloud index, BUILD side (v4.21.0, Claude & ChatGPT, work package 1).
 *
 * WHAT. A deterministic set of small JSON files, built from the knowledge folder
 * on this computer, from which a Cloudflare Worker on the person's own free
 * account answers the read tools exactly as the local MCP answers them. The
 * Worker never parses the whole brain: a free Worker has 10 ms of CPU and 50
 * subrequests per call, so every answer is precomputed, or computed from a few
 * small files. Reading those files is `cloud-index-read.js`.
 *
 * PURE. No network, no git, no write: `buildCloudIndex()` reads the knowledge
 * folder and returns the files as a Map (path → text). Publishing them (the
 * hidden branch `curator-cloud`) is work package 2. Never writes to stdout.
 *
 * WHAT GOES IN. Only the domains the person ticked. Never a Shared Brain copy
 * (`shared-*`, or a domain whose CLAUDE.md says `readonly: true`), never raw/,
 * conversations/ or anything outside `<domain>/wiki/**.md` for the wiki: every
 * wiki read passes `cloudReadable()`. That rule is narrower than Backup's own
 * credential rule (`isCredentialPath`, sync-safety.js): every credential-shaped
 * name is either not markdown or has a part starting with a dot, so none can
 * pass (scripts/test-cloud-index.js checks Backup's rule against this one, as
 * the oracle, rather than repeating a check that could never fire). The working
 * state enters only as the answers of the local tools (get_project_context at
 * include "index", get_working_state, list_projects), which read the brief, the
 * handoffs, the journal and the foundations INDEX, never a foundation's text.
 * A page holding a secret-looking string is a page like any other.
 *
 * SAME ANSWERS. The wiki is read through the MCP's own adapter and graph
 * (mcp/storage/local.js, mcp/graph.js), and every precomputed answer is the
 * local handler's own reply (get_index, get_tags, get_graph_overview and the
 * project tools are CALLED, not re-implemented). Search postings are built from
 * mcp/search-score.js's own tokens(). Three fields differ on purpose, and the
 * Worker must say so nowhere else:
 *   - list_domains has no `domains_path` (a path on this computer);
 *   - `machineIsThisMachine` / `machineIsThisHost` are false (the phone is not
 *     the computer that saved);
 *   - `ageSeconds` / `writtenAgeSeconds` are counted to `asOf` (the backup's
 *     time), from the `lastWriteAt` / `writtenAt` beside them; the Worker may
 *     recount them to its own clock from the same fields.
 *
 * FORMAT 3 (every file is compact JSON; `<d>` a domain slug, NNNN four digits;
 * format 3 = format 2 + pos.json and s/NNNN.json, and 4 KB shards: CPUFIX):
 *   manifest.json            { format, curator, asOf, asOfWords? ({ asOf,
 *                              byZone: { zone: "as of backup …" } }, format 3:
 *                              the Worker's footer words, made here so it
 *                              needs no Intl), source? ({ commit,
 *                              computer }: the backup it was built from),
 *                              list_domains (the answer), from_apps? ([slug]:
 *                              the brains started from Claude or ChatGPT, whose
 *                              answers the server labels), domains: [{ slug,
 *                              nodes, ids, pages, types, tags, shards, chunks,
 *                              wikiHash, index: { "<view>-<type|all>":
 *                              { of, zero } } }], projects: [{ domain, project,
 *                              scopes: [..] }], limits }
 *   d/<d>/slugs.json         { ids: [slug|null, …], order: [id, …] }: a page's
 *                              ID (what every posting refers to) is its place
 *                              in `ids`, `null` a free ID; `order` lists the IDs
 *                              in the graph's page order. The publisher reads it
 *                              (stable IDs); the Worker does not (format 3)
 *   d/<d>/pos.json           { pos: [place|null, …] }: each ID's place in the
 *                              graph's page order (search breaks ties by it)
 *   d/<d>/s/NNNN.json        { ids: [slug|null, …] }: the slugs of IDs
 *                              NNNN*IDS_PER_FILE … (64 a file), what a search
 *                              opens for its hits instead of every slug
 *   d/<d>/pages.json         get_index view "pages"'s source rows (graph.pages)
 *   d/<d>/t/NNNN.json        term shard { w: { word: [[idx, tf, …], [slug idx…],
 *                              [tag idx…]] }, n: { nameKey: [idx…] } }; a word
 *                              lives in shard hash32(first 4 letters) % shards,
 *                              so a prefix query reads the same shard
 *   d/<d>/c/NNNNN.json       body chunk { slug: { node (get_node's answer
 *                              without body), body, backlinks (get_backlinks'
 *                              list), summary? ({head} or {whole}) } }; a page
 *                              lives in chunk hash32(slug) % chunks; an empty
 *                              chunk is not written
 *   d/<d>/b/NNNNN.json       search cards, numbered as the chunks (format 3):
 *                              { slug: [path, type, tags, outgoing_count,
 *                              backlink_count, body] }, all a search hit reads
 *   d/<d>/i/<view>-<type|all>-<page>.json   get_index replies; page 0 is the
 *                              reply WITHOUT a page argument when it differs
 *                              from page 1 (a small index is plain markdown)
 *   d/<d>/a/tags.json, overview.json   get_tags / get_graph_overview, defaults
 *   p/list-projects.json     { all: list_projects, domains: { <d>: answer } }
 *   p/<d>/<project>/context-<key>.json   [page 1, page 2, …] of
 *                              get_project_context at include "index"
 *   p/<d>/<project>/state-<key>.json     get_working_state
 *                              (<key> = "list" without a scope, "latest" for
 *                              scope 'latest', or "s-<scope>")
 *
 * LIMITS (stated, measured by scripts/test-cloud-index.js): a get_index reply
 * ≤ 60 KB (INDEX_PAGE_BYTES; one over-long row is kept whole); a body chunk aims
 * at CHUNK_TARGET_BYTES and holds whole pages (a page larger than that is a
 * chunk of its own size); a term shard aims at SHARD_TARGET_BYTES; a project
 * context page ≤ 80 KB (CONTEXT_PAGE_BYTES); slugs.json and pages.json grow by
 * about 30 and 150 bytes a page. A wiki page is never cut.
 *
 * DETERMINISTIC. The same folder and the same `asOf` give the same bytes: keys
 * are written in sorted order, shard and chunk counts follow from sizes, and
 * nothing reads the clock. The graph's page order is the folder listing's, as
 * it is for the local tools (it decides ties in search).
 *
 * INCREMENTAL. Each domain's wiki part carries `wikiHash` (sha256 of every page
 * path and text, the format and the app version). Pass the previous build as
 * `previous` and a domain whose hash is unchanged is copied, not rebuilt; the
 * project answers are always rebuilt (they are small).
 *
 * STABLE IDS (format 2, WP2). With `previous`, a rebuilt domain keeps every
 * page's ID from the previous slugs.json: a new page takes a free ID or the
 * next one, a removed page frees its ID. So adding a page rewrites the shards
 * of its own words, the chunks of the pages it links, slugs.json, pages.json and
 * the get_index replies, not every shard (format 1 numbered pages by their
 * place, and one new page moved every later number). More than a quarter of
 * the IDs free (and over 16) and the domain is numbered afresh. The shard and
 * chunk counts are powers of two and stay as they were until the domain's size
 * is more than twice or under a quarter of what that count was made for, so a
 * page more does not move every page to another chunk. Without `previous` (or
 * from a format-1 build) the IDs are the graph order, and two such builds of
 * the same folder are the same bytes; with it the bytes depend on the previous
 * build too, while every answer stays the same.
 *
 * `previous.files` values are copied as they are when a domain is reused (the
 * publisher passes git blob ids there instead of texts); `manifest.json` and
 * each `d/<d>/slugs.json` must be text.
 */

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createStorageAdapter } from '../../mcp/storage/local.js';
import { buildGraph, invalidateGraph } from '../../mcp/graph.js';
import { tokens, words } from '../../mcp/search-score.js';
import { getIndexHandler } from '../../mcp/tools/index-tool.js';
import { getTagsHandler } from '../../mcp/tools/tags.js';
import { getGraphOverviewHandler } from '../../mcp/tools/overview.js';
import {
  getProjectContextHandler, getWorkingStateHandler, listProjectsHandler,
} from '../../mcp/tools/working-state.js';
import { listAllProjects, listWorkingScopes, curatorVersion } from './working-state.js';
import { getDomainsDir } from './config.js';
import { asOfWords, AS_OF_WORDS_RE } from '../../cloud/worker/util.js';
import { parseReadonlyFlag } from './files.js';
import { cloudMark } from './cloud-brain.js';
import {
  CLOUD_INDEX_FORMAT, IDS_PER_FILE, nameKey, termShard, nameShard, chunkOf, paths, scopeKey, stateKey, figureKeys,
} from './cloud-index-read.js';

export { CLOUD_INDEX_FORMAT };

// About one page per chunk (measured on 3,500 synthetic pages: a 48 KB chunk
// made a search open ~650 KB for its ten excerpts, 4 KB makes it ~150 KB).
export const CHUNK_TARGET_BYTES = 4 * 1024;
// Format 3 (CPUFIX 2026-12-20): 4 KB, was 24 KB. A search parses every shard it
// opens, and only 10-20 % of a 24 KB shard was the query's words (measured on
// a 6,600-page demo brain: ~400 KB of shards per cross-domain search, ~130 KB at 4 KB).
export const SHARD_TARGET_BYTES = 4 * 1024;
export const MAX_SHARDS = 4096;
export const MAX_CHUNKS = 65536;

/** More free IDs than this share (and over FREE_IDS_MIN) and a domain is numbered afresh. */
export const FREE_IDS_SHARE = 0.25;
export const FREE_IDS_MIN = 16;

const VIEWS = ['index', 'pages'];
const TYPES = [null, 'entity', 'concept', 'summary'];

/** Code-unit order (never localeCompare: it depends on the computer's locale). */
const byCodeUnits = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sortedObject = (entries) => Object.fromEntries([...entries].sort((x, y) => byCodeUnits(x[0], y[0])));
const bytes = (s) => Buffer.byteLength(s, 'utf8');
const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex');

/**
 * May the cloud index read this knowledge-folder path? Only `<domain>/wiki/…md`,
 * no part starting with a dot (so nothing Backup holds back as a credential).
 */
export function cloudReadable(rel) {
  if (typeof rel !== 'string' || !rel) return false;
  const parts = rel.split('/');
  if (parts.length < 3 || parts[1] !== 'wiki') return false;
  if (parts.some((p) => !p || p === '..' || p.startsWith('.'))) return false;
  return rel.toLowerCase().endsWith('.md');
}

/** The MCP adapter, narrowed to the ticked domains and to what cloudReadable allows. */
export function cloudStorage(base, domains) {
  const allowed = new Set(domains);
  return {
    getType: () => 'cloud-index',
    getBase: () => base.getBase(),
    baseExists: () => base.baseExists(),
    async listDomains() { return [...domains]; },
    async readFile(rel) { return cloudReadable(rel) && allowed.has(rel.split('/')[0]) ? base.readFile(rel) : null; },
    async listWikiFiles(domain) {
      if (!allowed.has(domain)) return [];
      return (await base.listWikiFiles(domain)).filter((f) => cloudReadable(`${domain}/wiki/${f.path}`));
    },
    // No countWikiFiles: the graph is built once per domain and released.
  };
}

/** Why a ticked domain is left out, or null when it may go in. */
async function leftOutReason(root, domain) {
  if (typeof domain !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(domain) || domain.length > 200) return 'not-a-domain';
  if (domain.toLowerCase().startsWith('shared-')) return 'shared-brain-copy';
  let schema;
  try { schema = await readFile(path.join(root, domain, 'CLAUDE.md'), 'utf8'); } catch { return 'not-a-domain'; }
  if (parseReadonlyFlag(schema)) return 'shared-brain-copy';
  return null;
}

// ── one domain's wiki part ─────────────────────────────────────────────────

/**
 * Page IDs for `slugs` (the graph's order), keeping those of `prevIds` (the
 * previous build's slugs.json `ids`). Returns { ids, order, renumbered }.
 */
export function assignIds(slugs, prevIds) {
  const fresh = () => ({ ids: slugs.slice(), order: slugs.map((_, i) => i), renumbered: true });
  if (!Array.isArray(prevIds)) return fresh();
  const here = new Set(slugs);
  const kept = new Set();
  const ids = prevIds.map((s) => {
    if (typeof s !== 'string' || !here.has(s) || kept.has(s)) return null;
    kept.add(s);
    return s;
  });
  const free = [];
  ids.forEach((s, i) => { if (s === null) free.push(i); });
  let f = 0;
  for (const s of slugs) {
    if (kept.has(s)) continue;
    if (f < free.length) ids[free[f++]] = s;
    else ids.push(s);
  }
  while (ids.length && ids[ids.length - 1] === null) ids.pop();
  const holes = ids.reduce((n, s) => n + (s === null ? 1 : 0), 0);
  if (holes > Math.max(FREE_IDS_MIN, ids.length * FREE_IDS_SHARE)) return fresh();
  const at = new Map();
  ids.forEach((s, i) => { if (s !== null) at.set(s, i); });
  return { ids, order: slugs.map((s) => at.get(s)), renumbered: false };
}

/**
 * A shard or chunk count: the power of two that brings the average file to its
 * target, or `prev` while that is within a factor of 2 above or 4 below it.
 */
export function stableCount(need, prev, max) {
  let fresh = 1;
  const want = Math.max(1, Math.ceil(need));
  while (fresh < want && fresh < max) fresh *= 2;
  const prevOk = Number.isInteger(prev) && prev >= 1 && prev <= max && (prev & (prev - 1)) === 0;
  if (prevOk && fresh <= prev * 2 && fresh * 4 >= prev) return prev;
  return fresh;
}

function wikiHashOf(domain, files, version) {
  const h = createHash('sha256');
  h.update(`cloud-index ${CLOUD_INDEX_FORMAT} ${version || ''} ${domain}\n`);
  // By path, not in the folder listing's order: another computer lists the same pages in another order,
  // and its index of them is reused (v4.22.0).
  for (const f of [...files].sort((a, b) => byCodeUnits(a.path, b.path))) { h.update(f.path); h.update('\u0000'); h.update(f.content); h.update('\u0000'); }
  return h.digest('hex');
}

async function buildDomain(domain, storage, out, prev = null) {
  invalidateGraph(domain);
  const graph = await buildGraph(domain, storage);
  try {
    const nodes = [...graph.nodes.values()];
    const { ids, order } = assignIds(nodes.map((n) => n.slug), prev && prev.ids);
    out.set(paths.slugs(domain), JSON.stringify({ ids, order }));
    // Format 3: what a search reads instead of slugs.json (the publisher still
    // reads slugs.json for the stable IDs). pos[id] = the page's place in the
    // graph's order, null for a free ID; s/NNNN holds IDS_PER_FILE slugs.
    const pos = ids.map(() => null);
    order.forEach((id, place) => { pos[id] = place; });
    out.set(paths.pos(domain), JSON.stringify({ pos }));
    for (let n = 0; n * IDS_PER_FILE < ids.length; n++) {
      out.set(paths.idsPart(domain, n), JSON.stringify({ ids: ids.slice(n * IDS_PER_FILE, (n + 1) * IDS_PER_FILE) }));
    }
    out.set(paths.pages(domain), JSON.stringify(graph.pages));

    // Postings: exactly the profile() of mcp/search-score.js, per page.
    const vocab = new Map();   // word → { p: [idx, tf…], s: [idx…], g: [idx…] }
    const names = new Map();   // nameKey → [idx…]
    const entry = (w) => { let e = vocab.get(w); if (!e) { e = { p: [], s: [], g: [] }; vocab.set(w, e); } return e; };
    // In ID order, so every posting list ascends and a new page is added at its end.
    ids.forEach((slug, j) => {
      if (slug === null) return;
      const node = graph.nodes.get(slug);
      const tf = new Map();
      for (const w of tokens(String(node.slug ?? '') + '\n' + String(node.body ?? ''))) tf.set(w, (tf.get(w) || 0) + 1);
      for (const [w, c] of tf) entry(w).p.push(j, c);
      for (const k of figureKeys(node.body ?? '')) if (!tf.has(k.slice(0, -1))) entry(k).p.push(j, 1);
      for (const w of new Set(tokens(node.slug))) entry(w).s.push(j);
      for (const w of new Set((node.tags || []).flatMap((t) => tokens(t)))) entry(w).g.push(j);
      const keys = new Set([nameKey(words(node.slug))]);
      const titleMatch = /^#{1,3}\s+(.+)/m.exec(String(node.body ?? ''));
      if (titleMatch) keys.add(nameKey(words(titleMatch[1])));
      for (const k of keys) if (k !== '') { if (!names.has(k)) names.set(k, []); names.get(k).push(j); }
    });
    const packed = new Map();
    let postBytes = 0;
    for (const [w, e] of vocab) {
      const v = e.g.length ? [e.p, e.s, e.g] : e.s.length ? [e.p, e.s] : [e.p];
      packed.set(w, v);
      postBytes += bytes(JSON.stringify(w)) + bytes(JSON.stringify(v)) + 2;
    }
    for (const [k, v] of names) postBytes += bytes(JSON.stringify(k)) + bytes(JSON.stringify(v)) + 2;
    const shards = stableCount(postBytes / SHARD_TARGET_BYTES, prev && prev.shards, MAX_SHARDS);
    const shardW = Array.from({ length: shards }, () => []);
    const shardN = Array.from({ length: shards }, () => []);
    for (const [w, v] of packed) shardW[termShard(w, shards)].push([w, v]);
    for (const [k, v] of names) shardN[nameShard(k, shards)].push([k, v]);
    for (let n = 0; n < shards; n++) {
      out.set(paths.shard(domain, n), JSON.stringify({ w: sortedObject(shardW[n]), n: sortedObject(shardN[n]) }));
    }

    // Body records: get_node, get_backlinks, get_summary, search cards.
    const summaries = new Map();
    for (const p of graph.pages) if (p.folder === 'summaries') summaries.set(p.slug, p.path);
    const records = [];
    let recBytes = 0;
    for (const node of nodes) {
      const backlinks = node.backlinks.map((b) => {
        const source = graph.nodes.get(b.slug);
        return { slug: b.slug, type: source?.type || 'unknown', tags: source?.tags || [], section: b.section };
      });
      const rec = {
        node: {
          slug: node.slug, path: node.path, type: node.type, tags: node.tags,
          source: node.source, created: node.created, date: node.date,
          outgoing_links: node.outgoing, outgoing_count: node.outgoing.length,
          backlinks: node.backlinks, backlink_count: node.backlinks.length,
        },
        body: node.body,
        backlinks,
      };
      const sumPath = `summaries/${node.slug}.md`;
      if (summaries.has(node.slug)) {
        const raw = await storage.readFile(`${domain}/wiki/${sumPath}`);
        if (raw !== null) {
          rec.summary = node.path === sumPath && raw.endsWith(node.body)
            ? { head: raw.slice(0, raw.length - node.body.length) }
            : { whole: raw };
        }
      }
      const text = JSON.stringify(rec);
      recBytes += bytes(text) + bytes(JSON.stringify(node.slug)) + 2;
      records.push([node.slug, rec]);
    }
    const chunks = stableCount(recBytes / CHUNK_TARGET_BYTES, prev && prev.chunks, MAX_CHUNKS);
    const byChunk = Array.from({ length: chunks }, () => []);
    for (const [slug, rec] of records) byChunk[chunkOf(slug, chunks)].push([slug, rec]);
    // An empty chunk is not written: the reader takes a missing chunk as empty.
    for (let n = 0; n < chunks; n++) if (byChunk[n].length) out.set(paths.chunk(domain, n), JSON.stringify(sortedObject(byChunk[n])));
    // Search cards (format 3), numbered as the chunks: what a search result
    // reads of a page (CPUFIX: half a chunk's bytes were links and backlinks).
    for (let n = 0; n < chunks; n++) {
      if (!byChunk[n].length) continue;
      out.set(paths.card(domain, n), JSON.stringify(sortedObject(byChunk[n].map(([slug, r]) => [slug,
        [r.node.path, r.node.type, r.node.tags, r.node.outgoing_count, r.node.backlink_count, r.body]]))));
    }

    // get_index, every view × type × page, as the local tool replies.
    const index = {};
    for (const view of VIEWS) {
      for (const type of TYPES) {
        const args = { domain, view, ...(type ? { type } : {}) };
        const key = `${view}-${type || 'all'}`;
        const zero = JSON.stringify(await getIndexHandler(args, storage));
        const first = await getIndexHandler({ ...args, page: 1 }, storage);
        // `of` 0: no paged form (e.g. "No index found"); page 0 answers every call.
        const of = first && typeof first === 'object' && first.ok === true && Number.isInteger(first.of) ? first.of : 0;
        for (let page = 1; page <= of; page++) {
          const reply = page === 1 ? first : await getIndexHandler({ ...args, page }, storage);
          out.set(paths.index(domain, view, type, page), JSON.stringify(reply));
        }
        const differs = of === 0 || zero !== out.get(paths.index(domain, view, type, 1));
        if (differs) out.set(paths.index(domain, view, type, 0), zero);
        index[key] = { of, zero: differs };
      }
    }
    out.set(paths.tags(domain), JSON.stringify(await getTagsHandler({ domain }, storage)));
    out.set(paths.overview(domain), JSON.stringify(await getGraphOverviewHandler({ domain }, storage)));

    const types = { entity: 0, concept: 0, summary: 0 };
    for (const p of graph.pages) types[p.type] = (types[p.type] || 0) + 1;
    return {
      slug: domain,
      nodes: nodes.length,
      ids: ids.length,
      pages: graph.pages.length,
      types,
      tags: graph.tags.length,
      shards,
      chunks,
      index,
    };
  } finally {
    // The graph holds every page body: never keep it in the app's memory.
    invalidateGraph(domain);
  }
}

// ── project answers ────────────────────────────────────────────────────────

/**
 * The answers' clock-dependent fields, made a function of the input: ages
 * counted to `asOfMs`, and "this computer" false (the phone is not it).
 */
export function normaliseSnapshot(value, asOfMs) {
  const walk = (v) => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!v || typeof v !== 'object') return;
    if (own(v, 'ageSeconds')) v.ageSeconds = ageTo(v.lastWriteAt, asOfMs, v.ageSeconds);
    if (own(v, 'writtenAgeSeconds')) v.writtenAgeSeconds = ageTo(v.writtenAt, asOfMs, v.writtenAgeSeconds);
    if (own(v, 'machineIsThisMachine')) v.machineIsThisMachine = false;
    if (own(v, 'machineIsThisHost')) v.machineIsThisHost = false;
    for (const k of Object.keys(v)) walk(v[k]);
  };
  walk(value);
  return value;
}
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function ageTo(iso, asOfMs, was) {
  if (was === null || was === undefined) return was;
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t) || !Number.isFinite(asOfMs)) return null;
  return Math.max(0, Math.round((asOfMs - t) / 1000));
}
/** The newest time in the project answers: `asOf` when none is given. */
function newestTime(values, keys = ['lastWriteAt', 'writtenAt', 'updatedAt', 'briefUpdatedAt']) {
  let best = NaN;
  const walk = (v) => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!v || typeof v !== 'object') return;
    for (const k of keys) {
      const t = own(v, k) ? Date.parse(v[k] || '') : NaN;
      if (Number.isFinite(t) && !(t <= best)) best = t;
    }
    for (const k of Object.keys(v)) walk(v[k]);
  };
  values.forEach(walk);
  return best;
}

async function contextPages(args, phone) {
  const internal = phone ? { phone } : {};
  const first = await getProjectContextHandler({ ...args, include: 'index' }, null, internal);
  const pages = [first];
  const of = first && first.foundations && first.foundations.continuation ? first.foundations.continuation.of : 1;
  for (let page = 2; page <= of; page++) pages.push(await getProjectContextHandler({ ...args, include: 'index', page }, null, internal));
  return pages;
}

function phoneState(ans, ticked) {
  if (!ans || typeof ans !== 'object') return ans;
  const r = ans.foundations && ans.foundations.repo;
  if (r && r.root) ans.foundations = { ...ans.foundations, repo: { ...r, root: null } };
  if (Array.isArray(ans.knowledgeDomains)) ans.knowledgeDomains = ans.knowledgeDomains.filter((d) => ticked.has(d));
  return ans;
}

async function buildProjects(ticked, problems, hidden) {
  const phone = { brains: ticked };
  const all = await listAllProjects();
  const here = (r) => ticked.has(r.domain) && !hidden.has(`${r.domain}/${r.project}`);
  const rows = (all.projects || []).filter(here);
  const items = [];
  for (const r of rows) {
    const base = { project: r.project, domain: r.domain };
    try {
      const idx = await listWorkingScopes(r.domain, { project: r.project });
      const scopes = [...new Set((idx && idx.ok && idx.scopes ? idx.scopes : []).map((s) => s.scope))].sort(byCodeUnits);
      const context = { latest: await contextPages(base, phone) };
      const state = {
        [stateKey(undefined)]: phoneState(await getWorkingStateHandler(base, null), ticked),
        [stateKey('latest')]: phoneState(await getWorkingStateHandler({ ...base, scope: 'latest' }, null), ticked),
      };
      for (const scope of scopes) {
        context[scopeKey(scope)] = await contextPages({ ...base, scope }, phone);
        state[stateKey(scope)] = phoneState(await getWorkingStateHandler({ ...base, scope }, null), ticked);
      }
      items.push({ domain: r.domain, project: r.project, scopes, context, state });
    } catch (err) {
      problems.push({ domain: r.domain, project: r.project, error: String(err && err.message || err).slice(0, 200) });
    }
  }
  // list_projects: the local answer per domain; for every domain, the local
  // answer when no row of an unticked domain was in it, else the same answer
  // over the ticked rows.
  const perDomain = [];
  for (const d of [...ticked].sort(byCodeUnits)) {
    const ans = await listProjectsHandler({ domain: d }, gatedListStorage(ticked));
    const held = (ans.projects || []).filter((p) => !here(p)).length;
    perDomain.push([d, held ? restrictProjectList(ans, here, { truncated: ans.truncated }, d) : ans]);
  }
  let everyDomain = await listProjectsHandler({}, null);
  const foreign = (all.projects || []).some((p) => !here(p)) || (everyDomain.projects || []).some((p) => !here(p)) || !!everyDomain.layout_warning || !!everyDomain.unlistedEntries;
  if (foreign) everyDomain = restrictProjectList(everyDomain, here, all);
  return { items, list: { all: everyDomain, domains: sortedObject(perDomain) } };
}
/** list_projects({domain}) validates the domain against storage.listDomains. */
function gatedListStorage(ticked) {
  return { listDomains: async () => [...ticked].sort(byCodeUnits), baseExists: async () => true, getBase: () => '' };
}
function restrictProjectList(answer, here, all, domain = null) {
  const projects = answer.projects.filter(here);
  const out = { ...answer, projects, total: projects.length, truncated: all.truncated === true };
  delete out.layout_warning;
  delete out.truncated_note;
  delete out.unlistedEntries;
  // The same sentences as listProjectsHandler (mcp/tools/working-state.js).
  out.report = projects.length
    ? `${projects.length} project${projects.length === 1 ? '' : 's'} with saved state${domain ? ` in '${domain}'` : ''}, newest first. `
      + `Most recent: '${projects[0].project}' in '${projects[0].domain}'`
      + (projects[0].newestScope ? ` / scope '${projects[0].newestScope}'` : '')
      + '. Ask the user which one they mean, then call get_working_state — do not guess.'
    : `No project has saved working state ${domain ? `in '${domain}'` : 'in any domain'} yet. `
      + 'Ask the user which project this is; a first save creates it under the domain they name.';
  return out;
}

// ── the build ──────────────────────────────────────────────────────────────

/** The previous build's IDs and counts for one domain, or null when unusable. */
function previousIds(prevFiles, d, was) {
  let ids = null;
  try {
    const text = prevFiles.get(paths.slugs(d));
    const v = typeof text === 'string' ? JSON.parse(text) : null;
    if (v && Array.isArray(v.ids) && v.ids.every((s) => s === null || typeof s === 'string')) ids = v.ids;
  } catch { ids = null; }
  return { ids, shards: was.shards, chunks: was.chunks };
}

/**
 * Build the cloud index of the knowledge folder (getDomainsDir()).
 *
 * @param {object} o
 * @param {string[]} o.domains   the domains the person ticked
 * @param {string}  [o.asOf]     ISO time the answers' ages count to (the backup's
 *                               time); default: the newest time in the project answers
 * @param {{files: Map<string,*>}} [o.previous]  the last build, for reuse and
 *                               stable IDs (see INCREMENTAL above)
 * @param {{commit: string, computer: string|null}} [o.source]  the backup it is
 *                               built from, said in the manifest
 * @param {string[]} [o.timeZones] zones (besides UTC) whose "as of backup" words
 *                               the manifest carries (`asOfWords`): the Worker
 *                               then needs no Intl, ~9 ms of CPU in a fresh isolate
 * @param {object} [o.cloud]     what this computer tells the server about its saves (cloud-manifest.js
 *                               cloudPart), written into the manifest as it is; without it the manifest is
 *                               byte for byte what it was before v4.25.0
 * @param {string[]} [o.hidden]  projects that wait, as `<domain>/<project>`: a start that is half made (cloud-publish.js). No
 *                               answer names them
 * @param {(n: number, of: number) => void} [o.onDomain] told after each domain: n of all are done
 * @returns {Promise<{files: Map<string,string>, manifest: object, leftOut: object[],
 *   problems: object[], reused: string[]}>}
 */
export async function buildCloudIndex({ domains = [], asOf = null, previous = null, source = null, timeZones = [], cloud = null, hidden = [], onDomain = null } = {}) {
  const root = getDomainsDir();
  const base = createStorageAdapter({ domainsPath: root });
  if (path.resolve(base.getBase()) !== path.resolve(root)) {
    throw new Error('cloud index: the MCP adapter and the app read different knowledge folders');
  }
  const version = curatorVersion();
  const leftOut = [];
  const ticked = [];
  const fromApps = [];
  for (const d of [...new Set(domains)].sort(byCodeUnits)) {
    const why = await leftOutReason(root, d);
    if (why) leftOut.push({ domain: String(d), reason: why });
    else {
      ticked.push(d);
      // Not caught: a mark that cannot be read now would be a brain of agents published as the owner's.
      if (cloudMark(await readFile(path.join(root, d, 'CLAUDE.md'), 'utf8')).marked) fromApps.push(d);
    }
  }
  const storage = cloudStorage(base, ticked);
  const prevFiles = previous && previous.files instanceof Map ? previous.files : null;
  let prevManifest = null;
  try { prevManifest = prevFiles && prevFiles.has(paths.manifest()) ? JSON.parse(prevFiles.get(paths.manifest())) : null; } catch { prevManifest = null; }
  if (!prevManifest || prevManifest.format !== CLOUD_INDEX_FORMAT || !Array.isArray(prevManifest.domains)) prevManifest = null;

  const files = new Map();
  const doms = [];
  const reused = [];
  let done = 0;
  const domainDone = () => { done++; if (onDomain) onDomain(done, ticked.length); };
  for (const d of ticked) {
    const wikiHash = wikiHashOf(d, await storage.listWikiFiles(d), version);
    const was = prevManifest ? prevManifest.domains.find((x) => x && x.slug === d) : null;
    const before = was && was.wikiHash === wikiHash ? was : null;
    if (before) {
      const prefix = `d/${d}/`;
      for (const [p, t] of prevFiles) if (p.startsWith(prefix)) files.set(p, t);
      doms.push(before);
      reused.push(d);
      domainDone();
      continue;
    }
    const info = await buildDomain(d, storage, files, was ? previousIds(prevFiles, d, was) : null);
    doms.push({ ...info, wikiHash });
    domainDone();
  }

  const problems = [];
  const tickedSet = new Set(ticked);
  const { items, list } = await buildProjects(tickedSet, problems, new Set(hidden));
  const asOfMs = asOf ? Date.parse(asOf) : newestTime(items.flatMap((i) => [i.context, i.state]));
  for (const it of items) {
    for (const [key, pages] of Object.entries(it.context)) files.set(paths.context(it.domain, it.project, key), JSON.stringify(normaliseSnapshot(pages, asOfMs)));
    for (const [key, ans] of Object.entries(it.state)) files.set(paths.workingState(it.domain, it.project, key), JSON.stringify(normaliseSnapshot(ans, asOfMs)));
  }
  files.set(paths.listProjects(), JSON.stringify(normaliseSnapshot(list, asOfMs)));

  const asOfIso = Number.isFinite(asOfMs) ? new Date(asOfMs).toISOString() : null;
  // The Worker's own words for this backup, by zone (cloud/worker/util.js asOfWords).
  const wordsByZone = (iso) => {
    const byZone = {};
    for (const z of [...new Set(['UTC', ...(Array.isArray(timeZones) ? timeZones : [])])].sort(byCodeUnits)) {
      if (typeof z !== 'string' || !z || z.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(z)) continue;
      let ok = true;
      try { new Intl.DateTimeFormat('en-GB', { timeZone: z }); } catch { ok = false; }
      // Only words of the one shape the Worker accepts (audit N-M1).
      if (ok) { const w = asOfWords(iso, z); if (AS_OF_WORDS_RE.test(w)) byZone[z] = w; }
    }
    return byZone;
  };
  // A handoff can be newer than the backup: it came here by "kept in step" and the pages did not (owner's test T7).
  // Said only then, per project, so an answer never gives two ages as one.
  const newer = (i) => {
    const t = newestTime(Object.values(i.state), ['writtenAt']);
    return asOfIso && t > asOfMs ? { handoff: { asOf: new Date(t).toISOString(), byZone: wordsByZone(new Date(t).toISOString()) } } : {};
  };
  const manifest = {
    format: CLOUD_INDEX_FORMAT,
    curator: version,
    asOf: asOfIso,
    ...(asOfIso ? { asOfWords: { asOf: asOfIso, byZone: wordsByZone(asOfIso) } } : {}),
    ...(source && typeof source.commit === 'string'
      ? { source: { commit: source.commit, computer: typeof source.computer === 'string' ? source.computer : null } } : {}),
    list_domains: { count: ticked.length, domains: [...ticked] },
    ...(fromApps.length ? { from_apps: fromApps } : {}),
    domains: doms,
    projects: items.map((i) => ({ domain: i.domain, project: i.project, scopes: i.scopes, ...newer(i) })),
    limits: { chunkTargetBytes: CHUNK_TARGET_BYTES, shardTargetBytes: SHARD_TARGET_BYTES },
    ...(cloud ? { cloud } : {}),
  };
  files.set(paths.manifest(), JSON.stringify(manifest));
  const sorted = new Map([...files].sort((a, b) => byCodeUnits(a[0], b[0])));
  return { files: sorted, manifest, leftOut, problems, reused };
}
