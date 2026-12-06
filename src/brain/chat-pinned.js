/**
 * src/brain/chat-pinned.js — "Select and ask" (Constellation CN-24, 2026-12-06):
 * the rules for an ask that reads EXACTLY the pages the user selected on the map.
 * PURE — no file, no network, no model; chat.js's buildPrompt calls these and
 * keeps the one budget loop (`fitCandidates`) and the one catalogue builder.
 *
 *   validatePinned(domain, pinned, pageSet) → { ok, value? , code?, error?, pages? }
 *       the request's `pinned` body field, checked BEFORE anything is streamed:
 *       1..200 unique domain-relative page paths of this domain, an origin
 *       from the closed list. 400 codes: invalid-pinned | pinned-too-many |
 *       pinned-unknown-page (`pages` names the unknown ones).
 *   orderPinned(pages, queryContext, message, rank) → candidates in prompt order:
 *       pages the instruction names first, then keyword score over the query
 *       context, then most linked (linksIn), then path (code units).
 *   pinnedLinksIn(paths, allPages) → Map(path → pages linking to it), by the
 *       reader's link rule (wiki-read.js wikiPageStats: a bare [[slug]] reaches
 *       an entity or a concept, a [[folder/slug]] that folder; a self-link is
 *       not counted).
 *   PINNED_INSTRUCTION — the ONE line the prompt adds for a selection.
 */

export const PINNED_MAX_PAGES = 200;
export const PINNED_ORIGINS = Object.freeze(['map-lasso', 'map-click', 'map-helper', 'map-search', 'map-page', 'view']);
export const PINNED_PATH_RE = /^(entities|concepts|summaries)\/[^/\\]+\.md$/;

/** The one line a selection adds to the instructions (CN-24.3). */
export const PINNED_INSTRUCTION =
  '- The user selected the pages above on the map. Answer ONLY from those selected pages ' +
  '(the ones loaded in full, and the selected titles in the catalogue); if they do not cover the question, ' +
  'say so plainly instead of answering from anything else.';

/** The catalogue header of a selection ask (replaces the domain catalogue's header). */
export const PINNED_CATALOGUE_HEADER =
  '[Selected on the map — FOR YOUR REFERENCE ONLY: the titles of the pages the user selected. ' +
  'Those not loaded in full below are sent by title only. Do NOT copy this list into your answer or ' +
  'reproduce bare file paths; cite what you use with [source: path].]';

const refuse = (code, error, pages) => ({ ok: false, status: 400, code, error, ...(pages ? { pages } : {}) });

/**
 * Check a send's `pinned` field. `pageSet` is the set of this domain's page
 * paths (domain-relative, `/`); pass null to check the shape only.
 * A path of another domain (`<domain>:<path>`), a traversal, an absolute path,
 * a non-string, a duplicate or a folder outside the three are all
 * `invalid-pinned`: the client strips other domains' pages before it sends.
 */
export function validatePinned(domain, pinned, pageSet) {
  if (!pinned || typeof pinned !== 'object' || Array.isArray(pinned)) {
    return refuse('invalid-pinned', 'pinned must be an object: { pages: [page paths], origin }.');
  }
  const { pages, origin } = pinned;
  if (!Array.isArray(pages) || pages.length === 0) {
    return refuse('invalid-pinned', 'pinned.pages must list at least one page.');
  }
  if (pages.length > PINNED_MAX_PAGES) {
    return refuse('pinned-too-many', `An ask can read at most ${PINNED_MAX_PAGES} selected pages; ${pages.length} were selected.`);
  }
  if (typeof origin !== 'string' || !PINNED_ORIGINS.includes(origin)) {
    return refuse('invalid-pinned', `pinned.origin must be one of ${PINNED_ORIGINS.join(', ')}.`);
  }
  const bad = [];
  const seen = new Set();
  let dup = false;
  for (const p of pages) {
    if (typeof p !== 'string' || p.length > 400 || !PINNED_PATH_RE.test(p) || p.includes('\0')) { bad.push(typeof p === 'string' ? p.slice(0, 120) : String(p)); continue; }
    if (seen.has(p)) dup = true;
    seen.add(p);
  }
  if (bad.length) return refuse('invalid-pinned', `These are not page paths of "${domain}": ${bad.slice(0, 5).join(', ')}.`, bad.slice(0, 20));
  if (dup) return refuse('invalid-pinned', 'pinned.pages lists a page twice.');
  if (pageSet) {
    const unknown = pages.filter((p) => !pageSet.has(p));
    if (unknown.length) {
      return { ...refuse('pinned-unknown-page', `${unknown.length} selected page${unknown.length === 1 ? ' is' : 's are'} not in "${domain}".`, unknown.slice(0, 200)),
        known: pages.filter((p) => pageSet.has(p)), value: { pages: pages.slice(), origin } };
    }
  }
  return { ok: true, value: { pages: pages.slice(), origin } };
}

const LINK_RE = /\[\[([^\]|#\n]+?)(\|[^\]]+)?\]\]/g;   // wiki-read.js's LINK_RE (the reader's rule)

/** How many OTHER pages link to each of `paths` (the reader's rule). */
export function pinnedLinksIn(paths, allPages) {
  const want = new Set(paths);
  const sources = new Map(paths.map((p) => [p, new Set()]));
  for (const src of Array.isArray(allPages) ? allPages : []) {
    if (!src || typeof src.path !== 'string' || typeof src.content !== 'string') continue;
    if (src.path === 'index.md' || src.path === 'log.md') continue;
    LINK_RE.lastIndex = 0;
    let m;
    while ((m = LINK_RE.exec(src.content)) !== null) {
      const raw = m[1].trim();
      const targets = raw.includes('/') ? [raw.split('/').slice(0, 2).join('/') + '.md'] : [`entities/${raw}.md`, `concepts/${raw}.md`];
      for (const t of targets) if (want.has(t) && t !== src.path) sources.get(t).add(src.path);
    }
  }
  return new Map([...sources].map(([p, s]) => [p, s.size]));
}

const byCodeUnits = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The prompt order of a selection (CN-24.3): named in the instruction → keyword
 * score over the query context → most linked → path. `pages` are
 * `{ path, content, linksIn }`; `rank` = `{ named: Set<path>, score(page) }`
 * (chat.js's own namedPagePaths over the message and scorePage over the query
 * context's tokens, so a selection is ranked with retrieval's own rules).
 * Returns `[{ page, score, priority: false, named }]`.
 */
export function orderPinned(pages, queryContext, message, rank = {}) {
  const named = rank.named instanceof Set ? rank.named : new Set();
  const score = typeof rank.score === 'function' ? rank.score : () => 0;
  return (Array.isArray(pages) ? pages : [])
    .map((page) => ({ page, score: score(page) || 0, priority: false, named: named.has(page.path), linksIn: Number.isFinite(page.linksIn) ? page.linksIn : 0 }))
    .sort((a, b) => (b.named - a.named) || (b.score - a.score) || (b.linksIn - a.linksIn) || byCodeUnits(a.page.path, b.page.path))
    .map(({ page, score: s, named: nm }) => ({ page, score: s, priority: false, named: nm }));
}
