/**
 * The cloud index, READ side (v4.21.0, Claude & ChatGPT). Pure: no Node module, no
 * file system, no network, no clock. It is the reference reader for the files
 * `cloud-index.js` builds, and the code the Worker (WP3) runs, so the phone's
 * answers and the computer's answers come from one place.
 *
 * Every function takes `read(path) → Promise<string|{json}|null>`, the index's own
 * files by their path in the index (see the format in cloud-index.js). The
 * reader parses each file once and counts the files it opened (`touched`),
 * which is what a Worker pays for: one subrequest and one JSON parse per file.
 *
 * SAME ANSWERS AS THE COMPUTER. The search is mcp/search-score.js's ranking,
 * re-run over precomputed postings instead of page bodies: the same terms(),
 * the same idf, the same prefix rule, the same name tier and the same order of
 * floating-point additions, so scores are equal bit for bit and the order is
 * the same (scripts/test-cloud-index.js compares every field with the local
 * search_wiki and search_cross_domain). The local file is imported, never
 * copied, for terms() and words(); the four constants and nameKey below are the
 * only restated lines, and the parity suite turns red if they drift.
 *
 * Never writes to stdout.
 */

import { terms, words, isCompound, displayScore } from '../../mcp/search-score.js';
import { isValidDomain, isValidSlug, normaliseSlug } from '../../mcp/util.js';
import { excerptFor } from '../public/next/shared/detail-lookup.js';

/** The format this reader understands; cloud-index.js writes the same number. */
export const CLOUD_INDEX_FORMAT = 3;

/** Page IDs per `d/<d>/s/NNNN.json` file (format 3): a search opens one small file per hit, not every slug. */
export const IDS_PER_FILE = 64;

// The scoring constants of mcp/search-score.js (not exported there).
const SLUG_BONUS = 3;
const TAG_BONUS = 2;
const PREFIX_MIN = 4;
const PREFIX_WEIGHT = 0.25;
// The excerpt lengths of mcp/tools/search.js and cross.js (the parity suite holds the two together).
const EXCERPT_MAX = 280;
const CROSS_EXCERPT_MAX = 220;

/** mcp/search-score.js nameKey: words in order, one trailing "s" dropped from words over 3 letters. */
export function nameKey(ws) {
  return ws.map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)).join(' ');
}

/** FNV-1a over UTF-16 code units, unsigned 32-bit. The one hash the format uses. */
export function hash32(s) {
  let h = 0x811c9dc5;
  const str = String(s);
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** The postings group of a word: its first 4 code units (the whole word when shorter). */
export function termGroup(word) { return String(word).slice(0, PREFIX_MIN); }
/**
 * FIGURES WITHOUT SEPARATORS (v4.22.0, audit F1 P2). A page that writes "1,287" (or 1.287, 1 287) is indexed under
 * "1287=" too: no page's own word ends so, the entry stands in the shard of "1287", and a search for 1287 finds it as
 * it finds any longer word, with no more reading. Asked the other way round ("1,287" where the page writes 1287 or
 * 1.287), rank() asks for the joined digits. The excerpt then shows the figure as the page writes it.
 */
const GROUPED = /(?<![\p{L}\d]|\d[.,])\d{1,3}(?:([.,’'\u0020\u00a0\u202f])\d{3})(?:\1\d{3})*(?!\d|[.,]\d)/gu;
export function figureKeys(text) { return [...new Set((String(text).match(GROUPED) || []).map((m) => m.replace(/\D/g, '')))].map((d) => d + '='); }
/** "€1,287" → "1287"; null when the term is no grouped figure. */
const joinedFigure = (term) => (/^[$€£]?\d{1,3}([.,])\d{3}(?:\1\d{3})*$/.test(term) ? term.replace(/\D/g, '') : null);
/** Which term shard holds a word (all words sharing their first 4 letters share a shard). */
export function termShard(word, shards) { return hash32(termGroup(word)) % shards; }
/** Which term shard holds an exact-name key. */
export function nameShard(key, shards) { return hash32('\u0000' + key) % shards; }
/** Which body chunk holds a page slug. */
export function chunkOf(slug, chunks) { return hash32(slug) % chunks; }

const pad = (n) => String(n).padStart(4, '0');
/** The index's file paths, in one place. */
export const paths = {
  manifest: () => 'manifest.json',
  slugs: (d) => `d/${d}/slugs.json`,
  // Format 3: what a search needs of slugs.json, in small files (a free Worker
  // has 10 ms of CPU: parsing every slug of a 3,500-page domain on each first
  // search cost more than the ranking). `pos` is each ID's place in the graph's
  // page order (search breaks ties by it); `s/NNNN` the slugs of IDs
  // NNNN*IDS_PER_FILE … +IDS_PER_FILE-1.
  pos: (d) => `d/${d}/pos.json`,
  idsPart: (d, n) => `d/${d}/s/${pad(n)}.json`,
  pages: (d) => `d/${d}/pages.json`,
  shard: (d, n) => `d/${d}/t/${pad(n)}.json`,
  chunk: (d, n) => `d/${d}/c/${String(n).padStart(5, '0')}.json`,
  // Format 3: a search hit's card, numbered as the chunks (chunkOf): what a
  // search result needs of a page and nothing more, so a search does not parse
  // every hit's backlinks and links (about half of a chunk's bytes).
  card: (d, n) => `d/${d}/b/${String(n).padStart(5, '0')}.json`,
  index: (d, view, type, page) => `d/${d}/i/${view}-${type || 'all'}-${page}.json`,
  tags: (d) => `d/${d}/a/tags.json`,
  overview: (d) => `d/${d}/a/overview.json`,
  listProjects: () => 'p/list-projects.json',
  context: (d, p, key) => `p/${d}/${p}/context-${key}.json`,
  workingState: (d, p, key) => `p/${d}/${p}/state-${key}.json`, // key: stateKey()
};
/** A project file's key: 'latest', or 's-' + the scope name. */
export const scopeKey = (scope) => (scope === undefined || scope === null || scope === '' || scope === 'latest' ? 'latest' : `s-${scope}`);
/**
 * A get_working_state file's key. Unlike get_project_context (whose scope
 * defaults to 'latest'), get_working_state WITHOUT a scope lists the scopes,
 * and with 'latest' opens the newest: two answers, two files.
 */
export const stateKey = (scope) => (scope === undefined || scope === null || scope === '' ? 'list' : scopeKey(scope));

const own = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);

/**
 * A reader over one index. `read(path)` returns the file's text or null.
 * `touched` is the set of files opened so far (each parsed once).
 *
 * `prefetch(paths)` (optional, WP3) is told, before a search or a walk opens
 * them one by one, which files it is about to need, so the Worker can fetch
 * them in ONE request instead of one each (a free Worker has 50 subrequests).
 * It is a hint only: the answers are the same with or without it.
 */
export function createCloudIndexReader(read, { prefetch = null } = {}) {
  const cache = new Map();
  const touched = new Set();
  async function hint(list) {
    if (typeof prefetch !== 'function') return;
    const want = [...new Set(list)].filter((p) => !cache.has(p));
    if (want.length) await prefetch(want);
  }
  async function json(p) {
    if (cache.has(p)) return cache.get(p);
    touched.add(p);
    const text = await read(p);
    // A Worker may hand over a file it already parsed (kept across calls), as
    // `{ json: value }`; the value is used as is and never changed here.
    const v = text === null || text === undefined ? null : typeof text === 'string' ? JSON.parse(text) : text.json;
    cache.set(p, v);
    return v;
  }
  async function manifest() {
    const m = await json(paths.manifest());
    if (!m || m.format !== CLOUD_INDEX_FORMAT) throw new Error(`cloud index format ${m && m.format} is not ${CLOUD_INDEX_FORMAT}`);
    return m;
  }
  async function domainOf(domain) {
    const m = await manifest();
    return (m.domains || []).find((d) => d.slug === domain) || null;
  }
  const notHere = (domain) => `Domain "${domain}" is not available here. Use list_domains.`;

  // ── records ───────────────────────────────────────────────────────────────
  async function recordOf(dom, slug) {
    const c = await json(paths.chunk(dom.slug, chunkOf(slug, dom.chunks)));
    return c && own(c, slug) ? c[slug] : null;
  }
  /** A page's search card: [path, type, tags, outgoing_count, backlink_count, body], or null. */
  async function cardOf(dom, slug) {
    const c = await json(paths.card(dom.slug, chunkOf(slug, dom.chunks)));
    return c && own(c, slug) ? c[slug] : null;
  }
  /** resolveNodeSlug (mcp/util.js) over the index: exact, normalised, article stripped. */
  async function resolveRecord(dom, raw) {
    if (typeof raw !== 'string' || !raw) return null;
    const cands = [raw];
    const norm = normaliseSlug(raw);
    if (norm) { cands.push(norm); const s = norm.replace(/^(the|a|an)-/, ''); if (s) cands.push(s); }
    for (const c of cands) {
      const r = await recordOf(dom, c);
      if (r && r.node) return { slug: c, rec: r };
    }
    return null;
  }

  // ── search (mcp/search-score.js rankNodesWithMeta over postings) ──────────
  async function wordEntry(dom, w) {
    const s = await json(paths.shard(dom.slug, termShard(w, dom.shards)));
    return s && own(s.w, w) ? s.w[w] : null;
  }
  /** Every term shard a search of `query` may open in `dom` (a superset). */
  function shardPlan(dom, query) {
    const out = [];
    const add = (w) => { out.push(paths.shard(dom.slug, termShard(w, dom.shards))); };
    for (const term of terms(query)) {
      add(term);
      const joined = joinedFigure(term);
      if (joined) add(joined);
      if (isCompound(term)) for (const w of words(term)) { add(w); if (w.length >= 5 && w.endsWith('e')) add(w.slice(0, -1)); }
      if (term.length >= 5 && term.endsWith('e')) add(term.slice(0, -1));
    }
    const key = nameKey(words(query));
    if (key !== '') out.push(paths.shard(dom.slug, nameShard(key, dom.shards)));
    return out;
  }
  async function heldWhole(dom, query) {
    const out = new Set();
    for (const t of terms(query)) if (isCompound(t) && (await wordEntry(dom, t))) out.add(t);
    return out;
  }
  /**
   * rankNodesWithMeta over the postings. Returns the first `limit` hits (as
   * `hits.slice(0, limit)` of the whole sorted list would), the number of
   * matching pages (`total`) and the cross-domain `weight`.
   *
   * CPU (a free Worker has 10 ms, measured in workerd, CPUFIX 2026-12-20): only
   * the pages a posting names are visited, never every page of the domain; the
   * per-term marks are stamps (term number + 1) instead of arrays cleared per
   * term; and only the hits asked for are put in order (a bounded insertion
   * with the same comparator, which is a total order: two pages never share a
   * place in the graph's order), not every matching page.
   */
  async function rank(dom, query, { held = null, limit } = {}) {
    let t = terms(query);
    const N = dom.nodes;
    if (t.length === 0 || N === 0) return { hits: [], total: 0, weight: 0 };
    // Arrays run over page IDs (format 2: a removed page leaves a free ID);
    // idf counts pages.
    const S = Number.isInteger(dom.ids) && dom.ids >= N ? dom.ids : N;
    if (t.some(isCompound)) {
      const next = [];
      for (const term of t) {
        if (isCompound(term) && !(held && held.has(term)) && !(await wordEntry(dom, term))) {
          const joined = joinedFigure(term);
          if (joined && ((await wordEntry(dom, joined)) || (await wordEntry(dom, joined + '=')))) next.push(joined);
          else next.push(...words(term));
        }
        else next.push(term);
      }
      t = [...new Set(next)];
      if (t.length === 0) return { hits: [], total: 0, weight: 0 };
    }
    const idfOf = (df) => Math.log(1 + (N - df + 0.5) / (df + 0.5));
    // TERM BY TERM over flat arrays. Each page still receives its additions in
    // mcp/search-score.js's order (term by term; per term: whole word, slug,
    // tag, prefix count, prefix slug, prefix tag), so every score is the same
    // float.
    const score = new Float64Array(S);
    const matched = new Uint8Array(S);
    const found = [];                                   // matched pages, as first met
    const inSlug = new Int32Array(S), inTag = new Int32Array(S);
    const seen = new Int32Array(S), preSlug = new Int32Array(S), preTag = new Int32Array(S);
    const preCnt = new Float64Array(S);
    const idf = [];
    for (let i = 0; i < t.length; i++) {
      const mark = i + 1;
      const term = t[i];
      const e = await wordEntry(dom, term);
      const p = e ? e[0] : [];
      const sl = e && e[1] ? e[1] : [];
      const tg = e && e[2] ? e[2] : [];
      const idfI = idfOf(p.length / 2);
      idf.push(idfI);
      for (let k = 0; k < p.length; k += 2) {
        const j = p[k];
        if (matched[j] === 0) { matched[j] = 1; found.push(j); }
        score[j] += (1 + Math.log(p[k + 1])) * idfI;
      }
      const slugBonus = isCompound(term) ? 2 * SLUG_BONUS : SLUG_BONUS;
      for (let k = 0; k < sl.length; k++) {
        const j = sl[k];
        inSlug[j] = mark;
        if (matched[j] === 0) { matched[j] = 1; found.push(j); }
        score[j] += slugBonus;
      }
      for (let k = 0; k < tg.length; k++) {
        const j = tg[k];
        inTag[j] = mark;
        if (matched[j] === 0) { matched[j] = 1; found.push(j); }
        score[j] += TAG_BONUS;
      }
      if (term.length < PREFIX_MIN || isCompound(term)) continue;
      // Prefix words: every word of the vocabulary that starts with the stem, in
      // the term's own shard (they all share its first four letters).
      const stem = term.length >= 5 && term.endsWith('e') ? term.slice(0, -1) : term;
      const s = await json(paths.shard(dom.slug, termShard(stem, dom.shards)));
      const ws = s && s.w ? s.w : {};
      const words_ = Object.keys(ws).filter((w) => w !== stem && w !== term && w.startsWith(stem));
      if (!words_.length) continue;
      const touchedPages = [];
      for (const w of words_) {
        const q = ws[w][0] || [];
        for (let k = 0; k < q.length; k += 2) {
          const j = q[k];
          if (seen[j] !== mark) { seen[j] = mark; preCnt[j] = 0; touchedPages.push(j); }
          preCnt[j] += q[k + 1];
        }
      }
      const preIdf = idfOf(touchedPages.length);
      for (const j of touchedPages) {
        if (matched[j] === 0) { matched[j] = 1; found.push(j); }
        score[j] += PREFIX_WEIGHT * (1 + Math.log(preCnt[j])) * preIdf;
      }
      const slugPages = [], tagPages = [];
      for (const w of words_) {
        for (const j of ws[w][1] || []) if (preSlug[j] !== mark) { preSlug[j] = mark; slugPages.push(j); }
        for (const j of ws[w][2] || []) if (preTag[j] !== mark) { preTag[j] = mark; tagPages.push(j); }
      }
      // Per page the slug addition still comes before the tag addition.
      for (const j of slugPages) {
        if (inSlug[j] === mark) continue;
        if (matched[j] === 0) { matched[j] = 1; found.push(j); }
        score[j] += PREFIX_WEIGHT * SLUG_BONUS;
      }
      for (const j of tagPages) {
        if (inTag[j] === mark) continue;
        if (matched[j] === 0) { matched[j] = 1; found.push(j); }
        score[j] += PREFIX_WEIGHT * TAG_BONUS;
      }
    }
    const queryKey = nameKey(words(query));
    const exact = new Uint8Array(S);
    if (queryKey !== '') {
      const s = await json(paths.shard(dom.slug, nameShard(queryKey, dom.shards)));
      if (s && own(s.n, queryKey)) {
        for (const j of s.n[queryKey]) {
          if (exact[j] === 1) continue;
          exact[j] = 1;
          if (matched[j] === 0) found.push(j);       // a page NAMED by the query always matches
        }
      }
    }
    const weight = idf.reduce((a, x) => a + x, 0);
    const total = found.length;
    // As many as hits.slice(0, limit) would keep, whatever `limit` is.
    const want = Array.prototype.slice.call({ length: total }, 0, limit).length;
    if (want === 0) return { hits: [], total, weight };
    // Ties go by the graph's page order, as on the computer (pos.json).
    const pos = total > 1 ? (await json(paths.pos(dom.slug))).pos : null;
    const before = (a, b) => (exact[a] !== exact[b] ? exact[a] > exact[b]
      : score[a] !== score[b] ? score[a] > score[b] : pos[a] < pos[b]);
    let top;
    if (want >= total) {
      top = found.slice();
      if (total > 1) top.sort((a, b) => (before(a, b) ? -1 : 1));
    } else {
      top = [];
      for (const j of found) {
        if (top.length === want && !before(j, top[want - 1])) continue;
        let lo = 0, hi = top.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (before(top[m], j)) lo = m + 1; else hi = m; }
        top.splice(lo, 0, j);
        if (top.length > want) top.pop();
      }
    }
    return { hits: top.map((j) => ({ idx: j, score: score[j], exact: exact[j] === 1 })), total, weight };
  }
  const partOf = (idx) => Math.floor(idx / IDS_PER_FILE);
  async function slugAt(dom, idx) {
    const s = await json(paths.idsPart(dom.slug, partOf(idx)));
    return s.ids[idx % IDS_PER_FILE];
  }
  return {
    touched,
    manifest,

    async listDomains() {
      const m = await manifest();
      return m.list_domains;
    },

    // search_wiki (mcp/tools/search.js)
    async searchWiki({ query, domain, max_results = 10 }) {
      if (!isValidDomain(domain)) return `Invalid domain name "${domain}". Use list_domains.`;
      const dom = await domainOf(domain);
      if (!dom) return notHere(domain);
      if (dom.nodes === 0) return `No wiki pages found in domain "${domain}".`;
      if (!query.trim()) return 'Empty query.';
      await hint([...shardPlan(dom, query), paths.pos(dom.slug)]);
      const { hits: top, total } = await rank(dom, query, { limit: max_results });
      if (top.length) {
        await hint(top.map(({ idx }) => paths.idsPart(dom.slug, partOf(idx))));
        const slugs = [];
        for (const { idx } of top) slugs.push(await slugAt(dom, idx));
        await hint(slugs.map((slug) => paths.card(dom.slug, chunkOf(slug, dom.chunks))));
      }
      const results = [];
      for (const { idx, score } of top) {
        const slug = await slugAt(dom, idx);
        const [path, type, tags, outgoingCount, backlinkCount, body] = await cardOf(dom, slug);
        results.push({
          slug, path, type, tags,
          score: displayScore(score),
          outgoing_count: outgoingCount, backlink_count: backlinkCount,
          excerpt: excerptFor(body, query, EXCERPT_MAX),
        });
      }
      return { query, domain, total_matches: total, returned: results.length, results };
    },

    // search_cross_domain (mcp/tools/cross.js), over the domains in the index
    async searchCross({ query, max_results_per_domain = 5 }) {
      const m = await manifest();
      const domains = m.list_domains && m.list_domains.domains ? m.list_domains.domains : [];
      if (domains.length === 0) return 'No domains found.';
      if (!query.trim()) return 'Empty query.';
      const doms = [];
      for (const d of domains) doms.push(await domainOf(d));
      await hint(doms.flatMap((dom) => (dom && dom.nodes ? [...shardPlan(dom, query), paths.pos(dom.slug)] : [])));
      const held = new Set();
      for (const dom of doms) if (dom.nodes) for (const t of await heldWhole(dom, query)) held.add(t);
      // Rank every domain first, then open the hits' slugs, then the excerpts'
      // chunks, each for every domain in one go: the order of the answer is the
      // same (ranks never read a chunk).
      const metas = [];
      for (const dom of doms) metas.push(await rank(dom, query, { held, limit: max_results_per_domain }));
      await hint(doms.flatMap((dom, k) => metas[k].hits.map(({ idx }) => paths.idsPart(dom.slug, partOf(idx)))));
      const wanted = [];
      for (let k = 0; k < doms.length; k++) {
        for (const { idx } of metas[k].hits) wanted.push(paths.card(doms[k].slug, chunkOf(await slugAt(doms[k], idx), doms[k].chunks)));
      }
      await hint(wanted);
      const merged = [];
      for (let k = 0; k < doms.length; k++) {
        const dom = doms[k];
        const meta = metas[k];
        for (const { idx, score, exact } of meta.hits) {
          const slug = await slugAt(dom, idx);
          const [, type, tags, , , body] = await cardOf(dom, slug);
          merged.push({
            hit: { domain: dom.slug, slug, type, tags, score: displayScore(score), excerpt: excerptFor(body, query, CROSS_EXCERPT_MAX) },
            exact, score, norm: score / Math.max(meta.weight, 1),
          });
        }
      }
      if (merged.length === 0) return `No results found for "${query}" across any domain.`;
      merged.sort((a, b) => (b.exact - a.exact) || (b.norm - a.norm) || (b.score - a.score));
      const all = merged.map((x) => x.hit);
      return { query, domains_searched: domains, total_matches: all.length, results: all };
    },

    // get_node (mcp/tools/nodes.js)
    async getNode({ slug, domain }) {
      if (!isValidDomain(domain)) return `Invalid domain name "${domain}". Use list_domains.`;
      if (!isValidSlug(slug)) return `Invalid slug "${slug}" — this is a SHAPE error, not "page not found". A slug is a page filename without ".md": ASCII letters, digits, hyphens, underscores, and interior dots ("claude-sonnet-3.5" is valid). It may not contain spaces, "/", "..", a leading or trailing dot, or non-ASCII characters. Do NOT retry with a slug you guessed — get the exact slug from get_index or search_wiki.`;
      const dom = await domainOf(domain);
      if (!dom) return notHere(domain);
      const hit = await resolveRecord(dom, slug);
      if (!hit) return `Page "${slug}" not found in domain "${domain}". Use search_wiki or get_index to find the correct slug.`;
      return { ...hit.rec.node, body: hit.rec.body };
    },

    // get_backlinks (mcp/tools/backlinks.js)
    async getBacklinks({ slug, domain }) {
      if (!isValidDomain(domain)) return `Invalid domain name "${domain}". Use list_domains.`;
      if (!isValidSlug(slug)) return `Invalid slug "${slug}".`;
      const dom = await domainOf(domain);
      if (!dom) return notHere(domain);
      const hit = await resolveRecord(dom, slug);
      if (!hit) return `Page "${slug}" not found in domain "${domain}".`;
      return { slug: hit.slug, domain, backlink_count: hit.rec.backlinks.length, backlinks: hit.rec.backlinks };
    },

    // get_summary (mcp/tools/summary.js): the file summaries/<slug>.md, whole
    async getSummary({ slug, domain }) {
      if (!isValidDomain(domain)) return `Invalid domain name "${domain}". Use list_domains.`;
      if (!isValidSlug(slug)) return `Invalid slug "${slug}".`;
      const dom = await domainOf(domain);
      const missing = `Summary "${slug}" not found in domain "${domain}". Use get_index to browse available summaries.`;
      if (!dom) return notHere(domain);
      const r = await recordOf(dom, slug);
      if (!r || !r.summary) return missing;
      return r.summary.whole !== undefined ? r.summary.whole : r.summary.head + r.body;
    },

    // get_index (mcp/tools/index-tool.js), precomputed per view, type and page.
    // `slugs` (grounding) is not precomputed: pages.json holds what it needs.
    async getIndex(args = {}) {
      const { domain } = args;
      if (!isValidDomain(domain)) return `Invalid domain name "${domain}". Use list_domains.`;
      const dom = await domainOf(domain);
      if (!dom) return notHere(domain);
      const view = args.view === undefined || args.view === null ? 'index' : args.view;
      const type = args.type === undefined || args.type === null ? null : args.type;
      const plan = dom.index && own(dom.index, `${view}-${type || 'all'}`) ? dom.index[`${view}-${type || 'all'}`] : null;
      if (!plan || args.slugs !== undefined) return { ok: false, reason: 'not-in-cloud-index', error: 'This form of get_index is answered on the computer only.' };
      const given = args.page !== undefined && args.page !== null;
      const page = given ? (typeof args.page === 'string' && /^\s*\d+\s*$/.test(args.page) ? Number(args.page) : args.page) : 1;
      if (!Number.isInteger(page) || page < 1) return { ok: false, reason: 'not-in-cloud-index', error: 'This form of get_index is answered on the computer only.' };
      if ((!given && plan.zero) || plan.of === 0) return json(paths.index(domain, view, type, 0));
      if (page > plan.of) {
        const what = view === 'pages' ? 'page list' : 'index';
        return {
          ok: false, reason: 'page-out-of-range', pages: plan.of,
          error: `The ${what} for '${domain}' arrives in ${plan.of} page${plan.of === 1 ? '' : 's'}; there is no page ${page}. `
            + (plan.of === 1 ? 'Everything is in the reply you get without `page`.' : `Ask for a page from 1 to ${plan.of}.`),
        };
      }
      return json(paths.index(domain, view, type, page));
    },

    // get_connected_nodes (mcp/tools/connected.js), walked over the body records:
    // each record carries the page's outgoing links, backlinks, type, tags and
    // body, in the graph's order, so the walk, the ranking and the previews are
    // the local tool's. The chunks of each hop are asked for together.
    async getConnected({
      slug, domain,
      depth = 1,
      direction = 'both',
      max_nodes = 60,
      preview_chars = 120,
      include_start_neighbourhood = true,
    }) {
      if (!isValidDomain(domain)) return `Invalid domain name "${domain}". Use list_domains.`;
      if (!isValidSlug(slug)) return `Invalid slug "${slug}".`;
      const dom = await domainOf(domain);
      if (!dom) return notHere(domain);
      const hit = await resolveRecord(dom, slug);
      if (!hit) return `Page "${slug}" not found in domain "${domain}".`;
      const startSlug = hit.slug;
      const recs = new Map([[startSlug, hit.rec]]);
      const exists = async (s) => {
        if (!recs.has(s)) { const r = await recordOf(dom, s); recs.set(s, r && r.node ? r : null); }
        return recs.get(s) !== null;
      };
      const maxDepth = Math.min(Math.max(1, depth), 2);
      const visited = new Map();
      visited.set(startSlug, 0);
      let frontier = [startSlug];
      const neighboursOf = (rec) => {
        const out = [];
        if (direction === 'outgoing' || direction === 'both') for (const link of rec.node.outgoing_links) out.push(link.slug);
        if (direction === 'incoming' || direction === 'both') for (const back of rec.node.backlinks) out.push(back.slug);
        return out;
      };
      for (let hop = 1; hop <= maxDepth; hop++) {
        const nextFrontier = [];
        const ask = [];
        for (const s of frontier) { const r = recs.get(s); if (r) for (const n of neighboursOf(r)) if (!recs.has(n) && isValidSlug(n)) ask.push(paths.chunk(dom.slug, chunkOf(n, dom.chunks))); }
        await hint(ask);
        for (const currentSlug of frontier) {
          const rec = recs.get(currentSlug);
          if (!rec) continue;
          for (const neighbour of neighboursOf(rec)) {
            if (!(await exists(neighbour))) continue;
            if (visited.has(neighbour)) continue;
            visited.set(neighbour, hop);
            nextFrontier.push(neighbour);
          }
        }
        if (nextFrontier.length === 0) break;
        frontier = nextFrontier;
      }
      const ranked = [];
      for (const [s, hop] of visited) {
        if (s === startSlug) continue;
        const r = recs.get(s);
        if (!r) continue;
        ranked.push({ r, hop, degree: r.node.backlink_count + r.node.outgoing_count });
      }
      ranked.sort((a, b) => a.hop - b.hop || b.degree - a.degree);
      const totalConnected = ranked.length;
      const cap = Math.max(1, max_nodes);
      const top = ranked.slice(0, cap);
      const connected = top.map(({ r, hop }) => {
        const entry = {
          slug: r.node.slug,
          type: r.node.type,
          tags: r.node.tags,
          hop,
          in_degree: r.node.backlink_count,
          out_degree: r.node.outgoing_count,
        };
        if (preview_chars > 0) entry.preview = r.body.slice(0, preview_chars).replace(/\s+/g, ' ').trim();
        return entry;
      });
      const result = {
        start: startSlug,
        domain,
        depth: maxDepth,
        direction,
        connected_count_total: totalConnected,
        connected_count_returned: connected.length,
        connected,
      };
      if (include_start_neighbourhood) {
        result.outgoing_from_start = hit.rec.node.outgoing_links;
        result.backlinks_to_start = hit.rec.node.backlinks;
      }
      if (totalConnected > connected.length) {
        result._hint = `${totalConnected - connected.length} more connected node(s) exist beyond max_nodes. ` +
          `Raise max_nodes, narrow direction to "outgoing"/"incoming", or inspect specific slugs via get_node.`;
      }
      return result;
    },

    // get_tags and get_graph_overview with their default arguments
    async getTags({ domain }) { const dom = await domainOf(domain); return dom ? json(paths.tags(domain)) : notHere(domain); },
    async getGraphOverview({ domain }) { const dom = await domainOf(domain); return dom ? json(paths.overview(domain)) : notHere(domain); },

    // list_projects: every domain in the index, or one
    async listProjects({ domain } = {}) {
      const l = await json(paths.listProjects());
      if (!domain) return l.all;
      return own(l.domains, domain) ? l.domains[domain] : { ok: false, error: notHere(domain) };
    },

    // get_project_context at include "index" and get_working_state, per scope
    async getProjectContext({ project, domain, scope, page }) {
      const pages = await json(paths.context(domain, project, scopeKey(scope)));
      if (!pages) return null;
      const n = page === undefined || page === null ? 1 : page;
      return pages[n - 1] || null;
    },
    async getWorkingState({ project, domain, scope }) {
      return json(paths.workingState(domain, project, stateKey(scope)));
    },
    /** Several scopes of one project in one go: one by one each would be a request of its own to GitHub. */
    async getWorkingStates({ project, domain, scopes }) {
      const files = scopes.map((scope) => paths.workingState(domain, project, stateKey(scope)));
      await hint(files);
      const out = [];
      for (const f of files) out.push(await json(f));
      return out;
    },
  };
}
