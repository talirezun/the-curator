// Shared: a chat ANSWER — its Markdown with numbered citation markers, and the
// one Sources list under it (v3.72.0, DESIGN.md §5, decision M4).
//
// ── WHAT THIS REPLACES ───────────────────────────────────────────────────
// Every citation used to be printed TWICE: the raw path inline (a
// `.chat-citation-tag` holding "summaries/x.md" — or, for `[source: a.md,
// b.md]`, ONE tag holding the comma-joined string, which opened the reader on
// a path that does not exist) AND a title chip in `.chat-cite-row` under the
// answer. The shape every answer engine converged on is a SHORT marker inline
// and the full reference ONCE: numbered markers `¹ ²`, numbered in order of
// first appearance, a repeated source re-using its number, and one Sources
// list of page chips in the page-type colours. No raw path is on the face; it
// is in each control's visually-hidden text and in the reader's header.
//
// ── PURE, AND WHY ────────────────────────────────────────────────────────
// No DOM, no state, no fetch: text in, `{ html, sources }` out. The view
// (views/chat.js, package P3) paints `html` inside `.chat-answer`, paints
// `sourcesHtml(sources)` under it, and wires ONE delegated click that maps a
// clicked `[data-cite-n]` / `[data-source-n]` to `sourceByNumber(sources, n)`
// and opens that page's `path`. The path is resolved from THIS list by number,
// never read back out of the DOM, so nothing a page or a model wrote can
// repoint a marker (the reason the old M3 fix had to move the path into text).
//
// ── THE API P3 WIRES ─────────────────────────────────────────────────────
//   renderAnswer(raw, { titles, citations, pages }) → { html, sources, mentions }
//     pages      m.citedPages (v3.76.0) — the cited strings the server found
//                to BE wiki pages; see pageTest below. mentions: the rest.
//     raw        the answer's Markdown (m.content)
//     titles     m.citationTitles (path → page title), optional
//     citations  m.citations (the server's list), optional — any path in it
//                that the text never cited inline is APPENDED to `sources`
//                after the inline ones, so the list never loses a page the
//                server recorded. Each entry is split on commas too (the
//                server's extraction keeps a comma list as ONE string).
//     sources    [{ n, path, folder, type, title }] — n from 1, in first-
//                appearance order; path RAW (unescaped); folder is
//                'entities' | 'concepts' | 'summaries' | null; type is
//                'entity' | 'concept' | 'summary' | 'other'.
//   sourcesHtml(sources, mentions, opts) → the Sources block ('' when there
//                is neither); the count is pages only, mentions listed apart.
//                Its rows are the kit table (shared/table.js) — see below.
//   sourceByNumber(sources, n) → the entry, or null for anything that is not
//                one of its numbers (so a stray attribute cannot index
//                outside the list)
//   pageTypeOf(path) → { folder, type }
//
// Styling: shared/answer.css (the answer body, headings, quote, rule, the
// inline marker, the Sources block) and shared/page-chip.css (the ONE page
// chip, shared with the reader). Both linked from index.html.
import { renderMarkdown, escHtml, splitCitationParts } from './markdown.js';
import { CITED_PAGES } from './words.js';
import { table } from './table.js';
import { pageKindTag } from './page-kind.js';
import { resolveCitedPath, linkTargetPath, mdLinkRe, isSourceLabel, cleanPageTitle, slugTitle, keyFactsParent } from './cited-path.js';

// Page type from the path's first segment — the same rule views/chat.js's
// folderOfPath and the reader's type chip use. Anything else is 'other'.
export function pageTypeOf(path) {
  const seg = String(path || '').split('/')[0];
  if (seg === 'entities') return { folder: 'entities', type: 'entity' };
  if (seg === 'concepts') return { folder: 'concepts', type: 'concept' };
  if (seg === 'summaries') return { folder: 'summaries', type: 'summary' };
  return { folder: null, type: 'other' };
}

// The chip label: the server's title for the path when it has one (an OWN
// property, so a path named `constructor` cannot read a function off the
// prototype), else the humanised basename — character-for-character the
// fallback views/chat.js's citationLabel/titleFromSlug has always shown, so a
// reopened old thread labels its sources exactly as before.
function sourceTitle(path, titles) {
  const p = String(path || '');
  if (titles && typeof titles === 'object' && Object.hasOwn(titles, p)) {
    const t = titles[p];
    if (typeof t === 'string' && t.trim()) return cleanPageTitle(t);
  }
  // no title of its own: the file name as words, without its date-and-hash tail (round V, item 5)
  return slugTitle(p);
}

// ── WHICH CITATIONS ARE PAGES (v3.76.0, truth audit F9) ──────────────────
// "SOURCES · 6 PAGES" was counting every `[source: …]` the model wrote, and
// four of the six were not pages at all: "Handoff State", "Catalogue", and a
// version list split in two. A mention is a PAGE only when it resolves to one:
//   · `pages` — the server's list of cited strings that ARE wiki pages
//     (`citedPages`, src/brain/chat.js, checked against the wiki it read).
//     When present it is the whole rule, strictly.
//     For an answer saved before v3.76.0 the view passes the server's
//     read-time check instead (`citedPagesNow`, GET /api/chat/:domain/:id).
//   · no `pages` at all (an older server): a mention the server gave a
//     TITLE (it only titles a real page) or one shaped like a page file — a
//     `.md` name with no spaces, optionally in a folder. Words ("handoff
//     state", "catalogue", "CLAUDE.md rows v3.69.0") are not presented as a
//     page.
// Everything that is not a page is kept, in its own list, as an UNVERIFIED
// MENTION — shown under the Sources, never numbered, never a button, never
// opened (there is no page to open).
const WIKI_PATH_RE = /^(?:[^/\s]+\/)*[^/\s]+\.md$/i;
function pageTest(opts) {
  if (Array.isArray(opts.pages)) {
    const set = new Set(opts.pages.filter((x) => typeof x === 'string'));
    return (key) => set.has(key);
  }
  const titles = opts.titles && typeof opts.titles === 'object' ? opts.titles : null;
  return (key) => (titles !== null && Object.hasOwn(titles, key)) || WIKI_PATH_RE.test(key);
}

/** The inline numbers in the domain's colour (Ask, m1): adds the identity
 *  class (`cur-sb-dot-N`, the SAME one the Sources rows' numbers wear) to every
 *  inline citation marker of an answer's html. A class that is not a plain
 *  identifier is ignored; no class (the map Off) leaves the html untouched. */
export function withCiteClass(html, cls) {
  if (typeof html !== 'string' || typeof cls !== 'string' || !/^[a-z0-9-]+$/.test(cls)) return html;
  return html.split('class="chat-cite-n"').join('class="chat-cite-n ' + cls + '"');
}

// A page-shaped link target that is not a page read: an unverified mention.
const PAGE_LINK_RE = /^(?:entities|concepts|summaries)\/[^/\s]+$/i;

export function renderAnswer(raw, opts) {
  const o = opts || {};
  const isPage = pageTest(o);
  // 2026-12-08: { supplement: article } — a cited Key Facts supplement is
  // numbered as its article (the server's citedVia); the supplement is kept
  // as that source's companion.
  const via = o.via && typeof o.via === 'object' && !Array.isArray(o.via) ? o.via : null;
  const viaOf = (k) => (via && Object.hasOwn(via, k) && typeof via[k] === 'string' && via[k] ? via[k] : null);
  const isPageOrVia = (k) => isPage(k) || viaOf(k) !== null;
  const knownList = Array.isArray(o.pages) ? o.pages.concat(via ? Object.keys(via) : []) : null;
  const readSetOf = Array.isArray(o.read) ? new Set(o.read.filter((x) => typeof x === 'string')) : null;
  const order = [];
  const index = new Map(); // a Map, not an object: paths are untrusted keys
  const companions = new Map();
  const mentions = [];
  const mentioned = new Set();
  const mention = (key) => { if (!mentioned.has(key)) { mentioned.add(key); mentions.push(key); } };
  const number = (key) => {
    if (!index.has(key)) { order.push(key); index.set(key, order.length); }
    return index.get(key);
  };
  const cite = (p) => {
    let key = String(p == null ? '' : p).trim();
    if (!key || key.length > 512) return 0;
    // `entities/x` (no .md) is the page `entities/x.md`, and
    // `summaries/summaries/x.md` (the folder twice) is `summaries/x.md`:
    // shared/cited-path.js, the SAME rule the server's citedPages used.
    if (!isPageOrVia(key)) { const real = resolveCitedPath(key, isPageOrVia, knownList); if (real) key = real; }
    let parent = viaOf(key);
    // round V, item 4: a Key Facts page the server did not fold (part 2 of an
    // article whose part 1 was) is that article's companion all the same, by
    // its file name — when the article is a known page or a source already
    if (parent === null) {
      const kp = keyFactsParent(key, (x) => isPage(x) || index.has(x) || (readSetOf !== null && readSetOf.has(x)));
      if (kp !== null) parent = kp;
    }
    if (parent !== null) {
      if (!companions.has(parent)) companions.set(parent, []);
      if (!companions.get(parent).includes(key)) companions.get(parent).push(key);
      key = parent;
    }
    if (!isPage(key) && !(readSetOf !== null && readSetOf.has(key) && parent !== null)) { mention(key); return 0; }
    return number(key);
  };
  // A markdown link `[label](target)` (shared/cited-path.js, the server's
  // extractCitations rule): numbered when the target resolves to a page READ
  // for this answer (`o.read`, the answer's readPaths) that is a source page;
  // with no read list, the server's verdict (`pages`) alone decides. A
  // page-shaped target that is not read is an unverified mention; anything
  // else (a URL) is no citation and its text is left as written.
  const read = Array.isArray(o.read) ? o.read.filter((x) => typeof x === 'string') : null;
  const readSet = read ? new Set(read) : null;
  cite.linkRe = mdLinkRe();
  cite.link = (target, label) => {
    if (isSourceLabel(label)) return 0;
    const t = linkTargetPath(target);
    if (!t || t.length > 512) return 0;
    // a Key Facts supplement of an article that was read counts as read (the
    // server's extractCitations rule): it is numbered as that article
    const isRead = readSet ? (k) => readSet.has(k) || (viaOf(k) !== null && readSet.has(viaOf(k))) : isPageOrVia;
    const real = resolveCitedPath(t, isRead, read ? read.concat(via ? Object.keys(via) : []) : knownList);
    // a page in the read list IS a page (the server recorded it as read), so
    // an answer saved before the server counted links numbers it too
    if (real && readSet) {
      const parent = viaOf(real);
      if (parent !== null) return cite(real);
      return number(real);
    }
    if (real && isPageOrVia(real)) return cite(real);
    if (PAGE_LINK_RE.test(t.replace(/^\.?\/+/, '').replace(/^wiki\//, ''))) mention(t);
    return 0;
  };
  // fix round R3: an answer's [[wikilink]] reads as the page's title (markdown.js)
  cite.wikiTitle = (target) => {
    const titles = o.titles && typeof o.titles === 'object' ? o.titles : null;
    if (!titles) return '';
    const bare = String(target || '').replace(/\.md$/, '').replace(/^\/+/, '');
    const keys = bare.includes('/') ? [bare + '.md'] : ['entities/' + bare + '.md', 'concepts/' + bare + '.md', 'summaries/' + bare + '.md'];
    for (const k of keys) if (Object.hasOwn(titles, k) && typeof titles[k] === 'string' && titles[k]) return titles[k];
    return '';
  };
  const html = renderMarkdown(raw, { cite });
  // The server's list, after the inline ones. Numbers are assigned here but
  // never shown inline — these pages were cited without a marker. Split by
  // the SAME rule the inline pass uses (splitCitationParts), so a comma inside
  // one mention never makes two.
  if (Array.isArray(o.citations)) {
    for (const c of o.citations) {
      if (typeof c !== 'string') continue;
      for (const part of splitCitationParts(c)) cite(part);
    }
  }
  const sources = order.map((path, i) => {
    const { folder, type } = pageTypeOf(path);
    const src = { n: i + 1, path, folder, type, title: sourceTitle(path, o.titles) };
    if (companions.has(path)) src.companions = companions.get(path).slice();
    return src;
  });
  return { html, sources, mentions };
}

/** The pages an answer QUOTED: each source's page and its companions (a Key
 *  Facts supplement numbered as its article) — what "read, not quoted"
 *  subtracts, so a quoted supplement is never counted as not quoted. */
export function quotedPathsOf(sources) {
  const out = [];
  for (const s of Array.isArray(sources) ? sources : []) {
    if (!s || typeof s.path !== 'string') continue;
    if (!out.includes(s.path)) out.push(s.path);
    for (const c of Array.isArray(s.companions) ? s.companions : []) if (typeof c === 'string' && !out.includes(c)) out.push(c);
  }
  return out;
}

// The bound and the `|| null` each cover the other — measured by mutation:
// removing either alone leaves scripts/test-next-answer.js §3 green, removing
// both turns it red. Both are kept; the bound states the rule.
export function sourceByNumber(sources, n) {
  const k = Number(n);
  if (!Array.isArray(sources) || !Number.isInteger(k) || k < 1 || k > sources.length) return null;
  return sources[k - 1] || null;
}



// 'other' reads "wiki page": it was "page", which made a screen reader say
// "page page" for a source outside the three folders.
const TYPE_WORD = Object.assign(Object.create(null), { entity: 'entity', concept: 'concept', summary: 'summary', other: 'wiki' });
// Pro's "kind" column (ASK-4): plain words, never pills — drawn as the kit's neutral kind tag (pageKindTag).
const KIND_COLUMN_WORD = Object.assign(Object.create(null), { entity: 'entity', concept: 'concept', summary: 'summary', other: 'page' });

// The Sources block. Every string that came from a page or a model goes
// through escHtml; the only attribute values are this file's own literals and
// the integer `n`. A row's accessible name reads "Source 3: Servant
// leadership, concept page" — the number is aria-hidden (spoken in words) and
// no path is in it or on the face, and no title= (hover-only text is a
// defect, test-next-title-affordances): the full title is the button's name.
//
// ── sourcesHtml(sources, mentions, opts) — Ask answer redesign (CONTRACT
// Amendment 6 §2.2, package H; PROPOSAL ASK-4, ASK-8, mockups m1 m2 m5) ─────
// ONE bordered block: the head "Sources · N quoted ⓘ", then ONE-LINE rows on
// the kit table (shared/table.js `table` + `drawnColumns`): the number (in the
// domain's colour when `map.numClass` is given) and the title. No raw path on
// the face in either mode (the reader and the drawer show it). A row press
// opens the page (views/chat/answer-actions.js wireAnswerBody, `data-src-row`).
//
//   opts.detail   Pro: the labelled columns "kind" (plain text) and "pages
//                 linking here" (only with `map.linksIn`, i.e. a layout).
//   opts.map      (any answer the thread draws; '' fields mean "not known"):
//     head       the head's words (default "Sources · N quoted")
//     words      the Map's words ({ unlinked, andMore, more }) — the ONE words
//                file (shared/constellation/model.js via SOURCES_WORDS)
//     unlinked   a Set of paths: "◌ stands alone", BOTH modes (a layout only;
//                with the map Off there is none and nothing is claimed)
//     linksIn    a Map path → N pages linking here (Pro column; a layout only)
//     outside    a Map path → words (CN-24.11), BOTH modes, on the row
//     numClass   the domain's identity class for each number
//     foldAfter  CN-20: rows after this many go in ONE "and N more" fold
//     fold       the caller's kit fold renderer (keeps its open state)
//     current    true: this answer is the one on the map
//     more       true while the answer streams ("more as the answer quotes them")
//     readRow    TRUSTED: views/chat/answer-parts.js readRowHtml — the last row
//     info       TRUSTED: the head's ⓘ (shared/button.js infoTip, key
//                'ask.sources'; with the map Off its `detail` says there is no
//                stands-alone / links column)
//     panel      true: the full-screen panel (320 px): no columns at all
//     headEnd    TRUSTED: a control at the head's end (the panel's "Hide list")
//     foot       TRUSTED: a foot line inside the block (the panel's cost,
//                drawn `data-never-pro` here)
//   Retired: `show`, `keyHtml`, `after`, `linkedFrom` (now `linksIn`), the type
//   legend and the colour-key line (into the ⓘ).
/** The "and N more" fold: the caller's kit fold (`map.fold`), else the same
 *  cur-fold markup drawn here (closed). `parts.metaHtml` / `bodyHtml` TRUSTED. */
function foldHtml(parts, map) {
  if (map && typeof map.fold === 'function') { const h = map.fold(parts); if (typeof h === 'string' && h) return h; }
  return '<details class="cur-fold answer-sources-fold"><summary class="cur-fold-summary"><span class="cur-fold-label">' + escHtml(parts.label) + '</span>' +
    (parts.metaHtml ? '<span class="cur-fold-meta">' + parts.metaHtml + '</span>' : '') + '</summary>' +
    '<div class="cur-fold-body">' + parts.bodyHtml + '</div></details>';
}

// A source numbered for its Key Facts supplement says so on its row (both modes).
export const COMPANION_WORDS = 'quoted from its Key Facts';

export function sourcesHtml(sources, mentions, opts) {
  const map = opts && opts.map && typeof opts.map === 'object' ? opts.map : {};
  const panel = map.panel === true;
  const detail = !!(opts && opts.detail) && !panel;
  const mw = map.words && typeof map.words === 'object' ? map.words : {};
  const mwText = (k) => (typeof mw[k] === 'string' ? mw[k] : '');
  // beside the map a number wears its domain's identity colour (the map's)
  const numClass = typeof map.numClass === 'string' && /^[a-z0-9-]+$/.test(map.numClass) ? ' ' + map.numClass : '';
  const list = (Array.isArray(sources) ? sources : []).filter((s) => s && typeof s === 'object');
  const loose = Array.isArray(mentions) ? mentions.filter((m) => typeof m === 'string' && m) : [];
  if (list.length === 0 && loose.length === 0) return '';
  // Mentions that are not pages: ONE quiet line, both modes (v3.76.0, F9).
  const mentionsHtml = loose.length
    ? '<div class="answer-mentions">'
      + escHtml(loose.length + (loose.length === 1 ? ' unverified mention' : ' unverified mentions')
        + ' — not a wiki page: ')
      + loose.map((m) => '<span class="answer-mention">' + escHtml(m) + '</span>').join(' · ')
      + '</div>'
    : '';
  const unlinked = map.unlinked instanceof Set ? map.unlinked : null;
  const linksMap = map.linksIn instanceof Map ? map.linksIn : (map.linkedFrom instanceof Map ? map.linkedFrom : null);
  const outsideOf = (p) => (map.outside instanceof Map && typeof map.outside.get(p) === 'string' ? map.outside.get(p) : '');
  // "◌ stands alone" (ASK-8): the Map's word (one words file), both modes;
  // only from a layout (`unlinked`), so with the map Off nothing is claimed.
  const aloneWord = mwText('unlinked') || 'stands alone';
  const noteOf = (s) => {
    const parts = [];
    // 2026-12-08: the answer quoted this article's Key Facts supplement
    if (Array.isArray(s.companions) && s.companions.length) parts.push({ cls: 'answer-src-companion', text: COMPANION_WORDS, mark: false });
    if (unlinked && unlinked.has(s.path)) parts.push({ cls: 'answer-src-alone', text: aloneWord, mark: true });
    const outs = outsideOf(s.path);
    if (outs) parts.push({ cls: 'answer-src-outside', text: outs, mark: false });
    return parts;
  };
  const notes = list.map(noteOf);
  const anyNote = notes.some((n) => n.length);
  const links = detail && linksMap !== null;
  // Fix round B (B6): the side notes ("◌ stands alone", "from the earlier
  // answer, not in your selection") sit INSIDE the title's cell, after the
  // title, no longer in a column of their own: the kit's one-line table gives
  // every column after the first its full width, so a long note crushed the
  // title to "Notes on …" (l1–l3). In the cell the note gives way first
  // (answer.css .answer-src-notes): at most about a third of the row's text room,
  // ellipsized, its full words as its tooltip; the title keeps the rest.
  const columns = [
    { id: 'page', label: '' },
    ...(detail ? [{ id: 'kind', label: 'kind', align: 'right' }] : []),
    ...(links ? [{ id: 'links', label: 'pages linking here', numeric: true }] : []),
  ];
  const rowOf = (s, k) => {
    const type = Object.hasOwn(TYPE_WORD, s.type) ? s.type : 'other';
    const n = String(Number.isInteger(s.n) ? s.n : 0);
    const note = notes[k];
    const cells = {
      // The press target is the kit table's first-cell button; its name reads
      // "Source 3: Servant leadership, concept page, stands alone". No path.
      page: { html: '<span class="answer-src" data-src-row="' + n + '">' +
        '<span class="answer-src-n' + numClass + '" aria-hidden="true">' + n + '</span>' +
        '<span class="visually-hidden">Source ' + n + ': </span>' +
        '<span class="answer-src-title">' + escHtml(s.title) + '</span>' +
        '<span class="visually-hidden">, ' + TYPE_WORD[type] + ' page' +
          note.map((x) => ', ' + escHtml(x.text)).join('') + '</span>' +
        (note.length ? '<span class="answer-src-notes" data-never-pro aria-hidden="true" title="' + escHtml(note.map((x) => x.text).join(' · ')) + '">' +
          note.map((x) => '<span class="' + x.cls + '">' + (x.mark ? '<span class="answer-src-alone-mark"></span>' : '') +
            '<span class="answer-src-note-t">' + escHtml(x.text) + '</span></span>').join('') + '</span>' : '') +
        '</span>' },
    };
    // pre-release consistency pass (owner 2026-12-08): the word is the kit's KIND tag with the app's page-type dot
    // (shared/page-kind.js) — the same tag the map's cards and the read drawer show; never a pill or a chip
    if (detail) cells.kind = { html: '<span class="answer-src-kind">' + pageKindTag(KIND_COLUMN_WORD[type]) + '</span>' };
    if (links) {
      const v = linksMap.get(s.path);
      cells.links = Number.isInteger(v) && v >= 0 ? v : { text: '—' };
    }
    return { id: 'src-' + n, cells };
  };
  const tableOf = (rows) => table({
    id: 'answer-sources', compact: true, line: true, opens: true, pro: true,
    columns, rows,
  });
  const rows = list.map(rowOf);
  // A long list (CN-20): the first `foldAfter` rows, then the rest in ONE
  // fold "and N more" — every quoted page stays in the list, one press away.
  const foldAfter = Number.isInteger(map.foldAfter) && map.foldAfter > 0 && rows.length > map.foldAfter + 2 ? map.foldAfter : 0;
  let body = '';
  if (rows.length && foldAfter) {
    const folded = list.slice(foldAfter);
    const foldedUnlinked = unlinked ? folded.filter((s) => unlinked.has(s.path)).length : 0;
    const foldedOutside = folded.filter((s) => outsideOf(s.path)).length;
    body = tableOf(rows.slice(0, foldAfter)) +
      // the kit's ONE fold (cur-fold), drawn by the caller's `fold` (it keeps
      // its open state across repaints — fix round 4, F7). A fact that is
      // never Pro-only ("stands alone") is also said on the fold's own line.
      foldHtml({
        label: typeof mw.andMore === 'function' ? mw.andMore(rows.length - foldAfter) : 'and ' + (rows.length - foldAfter) + ' more',
        metaHtml: (foldedUnlinked ? '<span class="answer-sources-fold-note" data-never-pro>' + escHtml(foldedUnlinked + ' ' + aloneWord) + '</span>' : '') +
          (foldedOutside ? '<span class="answer-sources-fold-note" data-never-pro>' + escHtml(foldedOutside + ' ' + (foldedOutside === 1 ? 'is' : 'are') + ' not in your selection') + '</span>' : ''),
        bodyHtml: tableOf(rows.slice(foldAfter)),
      }, map);
  } else if (rows.length) {
    body = tableOf(rows);
  }
  // THE COUNT IS PAGES, AND ONLY PAGES (v3.76.0, F9).
  const headWords = typeof map.head === 'string' && map.head && list.length ? map.head
    : list.length ? CITED_PAGES + ' · ' + list.length + ' quoted' : CITED_PAGES + ' · no wiki page';
  const cut = headWords.indexOf(' · ');
  const headHtml = cut > 0
    ? '<strong class="answer-sources-name">' + escHtml(headWords.slice(0, cut)) + '</strong>' + escHtml(headWords.slice(cut))
    : '<strong class="answer-sources-name">' + escHtml(headWords) + '</strong>';
  const more = map.more === true ? '<div class="answer-sources-more">' + escHtml(mwText('more')) + '</div>' : '';
  return (
    '<section class="answer-sources' + (detail ? ' is-pro' : '') + (panel ? ' is-panel' : '') + (map.current === true ? ' is-on-map' : '') + '" aria-label="Cited pages">' +
      '<div class="answer-sources-head"><span class="answer-sources-words">' + headHtml + '</span>' +
        (typeof map.info === 'string' ? map.info : '') +
        (typeof map.headEnd === 'string' && map.headEnd ? '<span class="answer-sources-head-end">' + map.headEnd + '</span>' : '') +
      '</div>' +
      body + more +
      (typeof map.readRow === 'string' ? map.readRow : '') +
      mentionsHtml +
      (typeof map.foot === 'string' && map.foot ? '<div class="answer-sources-foot">' + map.foot + '</div>' : '') +
    '</section>'
  );
}
