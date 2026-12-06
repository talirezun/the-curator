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
//   sourcesHtml(sources, mentions) → the Sources block ('' when there is
//                neither); the count is pages only, mentions listed apart
//   sourceByNumber(sources, n) → the entry, or null for anything that is not
//                one of its numbers (so a stray attribute cannot index
//                outside the list)
//   pageTypeOf(path) → { folder, type }
//
// Styling: shared/answer.css (the answer body, headings, quote, rule, the
// inline marker, the Sources block) and shared/page-chip.css (the ONE page
// chip, shared with the reader). Both linked from index.html.
import { renderMarkdown, escHtml, splitCitationParts } from './markdown.js';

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
    if (typeof t === 'string' && t.trim()) return t.trim();
  }
  const slug = p.split('/').pop().replace(/\.md$/i, '');
  return slug ? slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : p;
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

export function renderAnswer(raw, opts) {
  const o = opts || {};
  const isPage = pageTest(o);
  const order = [];
  const index = new Map(); // a Map, not an object: paths are untrusted keys
  const mentions = [];
  const mentioned = new Set();
  const cite = (p) => {
    let key = String(p == null ? '' : p).trim();
    if (!key || key.length > 512) return 0;
    // `entities/x` (no .md) is the page `entities/x.md` - only a path-shaped
    // key, so a word like "catalogue" is never turned into a page.
    if (!isPage(key) && key.indexOf('/') !== -1 && !/\.md$/i.test(key) && isPage(key + '.md')) key += '.md';
    if (!isPage(key)) {
      if (!mentioned.has(key)) { mentioned.add(key); mentions.push(key); }
      return 0;
    }
    if (!index.has(key)) { order.push(key); index.set(key, order.length); }
    return index.get(key);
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
    return { n: i + 1, path, folder, type, title: sourceTitle(path, o.titles) };
  });
  return { html, sources, mentions };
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

// The Sources block. Every string that came from a page or a model goes
// through escHtml; the only attribute values are this file's own literals and
// the integer `n`. The chip's accessible name reads "Source 3: Servant
// leadership, concept page, concepts/servant-leadership.md" — the number and
// dot are aria-hidden (the number is spoken in words, the dot's meaning is
// the type word), and the path is visually hidden, never a `title=` tooltip.
//
// `opts.detail` (Pro, v4.5.0): each chip also SHOWS the page's type and path
// (visibly, in the code face), which Simple keeps for screen readers only.
//
// `opts.map` (Constellation, CN-8 / CN-18; only while the Map is available —
// with the map Off this block is byte-identical to before):
//   head       the head's words ("Sources · 8 quoted · 50 pages read for this
//              answer"), from views/chat/map-model.js sourcesHeadWords
//   show       true: the head carries "Show on the map" (`data-map-show`)
//   unlinked   a Set of paths: each such chip says, visibly and in its
//              accessible name, "not linked to the other quoted pages" — the
//              words for the map's dashed ring, so the ring is never the only
//              place that fact is said
//   linkedFrom (Pro) a Map path → N, the layout's `linksIn` (pages linking TO
//              it, the reader's backlinks count): "linked from N pages"
//   more       true while the answer streams: a last quiet line "more as the
//              answer quotes them"
//   after      TRUSTED markup after the list (Pro's "Also read · N pages",
//              views/chat/page.js alsoReadHtml)
//   numClass   the domain's identity class for each number (beside the map)
//   keyHtml    TRUSTED markup: that colour's one key line (views/chat/map.js)
//   outside    (CN-24.11) a Map path → words: a quoted page of an answer
//              asked about a selection that is NOT in that selection says so
//              on its row — "from the earlier answer, not in your selection"
//              or "not in your selection" — visibly and in its accessible
//              name, in BOTH modes (views/chat/selection-model.js outsideNotes)
//   words      the Map's words for this slot — { show, more, unlinked,
//              linkedFrom(n) } — from shared/constellation/model.js, the ONE
//              words file (views/chat/map-model.js SOURCES_WORDS); this module
//              keeps no copy of them (integration, 2026-12-05)
/** The "and N more" fold: the caller's kit fold (`map.fold`), else the same
 *  cur-fold markup drawn here (closed). `parts.metaHtml` / `bodyHtml` TRUSTED. */
function foldHtml(parts, map) {
  if (map && typeof map.fold === 'function') { const h = map.fold(parts); if (typeof h === 'string' && h) return h; }
  return '<details class="cur-fold answer-sources-fold"><summary class="cur-fold-summary"><span class="cur-fold-label">' + escHtml(parts.label) + '</span>' +
    (parts.metaHtml ? '<span class="cur-fold-meta">' + parts.metaHtml + '</span>' : '') + '</summary>' +
    '<div class="cur-fold-body">' + parts.bodyHtml + '</div></details>';
}

export function sourcesHtml(sources, mentions, opts) {
  const detail = !!(opts && opts.detail);
  const map = opts && opts.map && typeof opts.map === 'object' ? opts.map : null;
  const mw = map && map.words && typeof map.words === 'object' ? map.words : {};
  const mwText = (k) => (typeof mw[k] === 'string' ? mw[k] : '');
  // beside the map a number wears its domain's identity colour (the map's)
  const numClass = map && typeof map.numClass === 'string' && /^[a-z0-9-]+$/.test(map.numClass) ? ' ' + map.numClass : '';
  const list = Array.isArray(sources) ? sources : [];
  const loose = Array.isArray(mentions) ? mentions.filter((m) => typeof m === 'string' && m) : [];
  if (list.length === 0 && loose.length === 0) return '';
  // THE COUNT IS PAGES, AND ONLY PAGES (v3.76.0, F9). With none resolved the
  // head says so rather than "0 pages" beside a list of mentions.
  const count = list.length === 0 ? 'no wiki page'
    : list.length + (list.length === 1 ? ' page' : ' pages');
  const mentionsHtml = loose.length
    ? '<div class="answer-mentions">'
      + escHtml(loose.length + (loose.length === 1 ? ' unverified mention' : ' unverified mentions')
        + ' — not a wiki page: ')
      + loose.map((m) => '<span class="answer-mention">' + escHtml(m) + '</span>').join(' · ')
      + '</div>'
    : '';
  sources = list;
  const present = new Set();
  let chips = '';
  // A long list (CN-20, the Map): the first `foldAfter` rows, then the rest in
  // ONE fold "and N more" — every quoted page stays in the list, one press away.
  const foldAfter = map && Number.isInteger(map.foldAfter) && map.foldAfter > 0 && list.length > map.foldAfter + 2 ? map.foldAfter : 0;
  let rowNo = 0;
  let chipsMore = '';
  let foldedUnlinked = 0; // rows inside the fold that say "not linked …" (said on the fold's own line too)
  let foldedOutside = 0;  // rows inside the fold that say "… not in your selection" (CN-24.11, said on the fold's line too)
  const outsideOf = (p) => (map && map.outside instanceof Map && typeof map.outside.get(p) === 'string' ? map.outside.get(p) : '');
  for (const s of sources) {
    if (!s || typeof s !== 'object') continue;
    rowNo++;
    if (foldAfter && rowNo === foldAfter + 1) { chipsMore = chips; chips = ''; }
    const type = Object.hasOwn(TYPE_WORD, s && s.type) ? s.type : 'other';
    present.add(type);
    const n = String(Number.isInteger(s.n) ? s.n : 0);
    const unl = !!(map && map.unlinked instanceof Set && map.unlinked.has(s.path));
    if (unl && foldAfter && rowNo > foldAfter) foldedUnlinked++;
    const outs = outsideOf(s.path);
    if (outs && foldAfter && rowNo > foldAfter) foldedOutside++;
    const from = map && detail && map.linkedFrom instanceof Map && Number.isInteger(map.linkedFrom.get(s.path))
      ? map.linkedFrom.get(s.path) : null;
    chips +=
      '<button type="button" class="page-chip page-chip-' + type + (unl ? ' page-chip-unlinked' : '') + '" data-source-n="' + n + '">' +
        '<span class="page-chip-n' + numClass + '" aria-hidden="true">' + n + '</span>' +
        '<span class="page-chip-dot" aria-hidden="true"></span>' +
        '<span class="visually-hidden">Source ' + n + ': </span>' +
        '<span class="page-chip-label">' + escHtml(s.title) + '</span>' +
        (detail
          ? '<span class="visually-hidden">, </span><span class="page-chip-meta">' + TYPE_WORD[type] +
            '<span aria-hidden="true"> · </span><span class="visually-hidden"> page, </span>' + escHtml(s.path) + '</span>'
          : '<span class="visually-hidden">, ' + TYPE_WORD[type] + ' page, ' + escHtml(s.path) + '</span>') +
        (from !== null ? '<span class="page-chip-meta"><span aria-hidden="true"> · </span><span class="visually-hidden">, </span>' +
          escHtml(typeof mw.linkedFrom === 'function' ? mw.linkedFrom(from) : String(from)) + '</span>' : '') +
        (unl ? '<span class="page-chip-sub" data-never-pro><span class="visually-hidden">, </span>' + escHtml(mwText('unlinked')) + '</span>' : '') +
        (outs ? '<span class="page-chip-sub page-chip-outside" data-never-pro><span class="visually-hidden">, </span>' + escHtml(outs) + '</span>' : '') +
      '</button>';
  }
  // The legend names only the types on screen, in the fixed order the rest
  // of the app uses. aria-hidden: each chip already says its type in words.
  let legend = '';
  for (const t of ['entity', 'concept', 'summary']) {
    if (present.has(t)) legend += '<span class="answer-legend-item"><span class="page-chip-dot page-chip-dot-' + t + '"></span>' + t + '</span>';
  }
  const headWords = map && typeof map.head === 'string' && map.head && list.length ? map.head : 'Sources · ' + count;
  const show = map && map.show === true && list.length
    ? '<button type="button" class="kit-link answer-map-show" data-map-show>' + escHtml(mwText('show')) + '<span aria-hidden="true">›</span></button>'
    : '';
  const more = map && map.more === true ? '<div class="answer-sources-more">' + escHtml(mwText('more')) + '</div>' : '';
  return (
    '<section class="answer-sources' + (map && map.current === true ? ' is-on-map' : '') + '" aria-label="Sources">' +
      (show
        ? '<div class="answer-sources-head answer-sources-head-map"><span>' + escHtml(headWords) + '</span>' + show + '</div>'
        : '<div class="answer-sources-head">' + escHtml(headWords) + '</div>') +
      (foldAfter
        ? '<div class="answer-sources-list">' + chipsMore + '</div>' +
          // the kit's ONE fold (cur-fold), drawn by the caller's `fold` (views/chat/map.js
          // renders it through section.js renderFoldRow and keeps its open state across
          // the thread's repaints — fix round 4, F7; this module stays import-pure).
          // A fact that is never Pro-only (a row "not linked …") is also said on the
          // fold's own line, never only behind it.
          foldHtml({
            label: typeof mw.andMore === 'function' ? mw.andMore(list.length - foldAfter) : String(list.length - foldAfter),
            metaHtml: (foldedUnlinked ? '<span class="answer-sources-fold-note" data-never-pro>' + escHtml(foldedUnlinked + ' ' + mwText('unlinked')) + '</span>' : '') +
              (foldedOutside ? '<span class="answer-sources-fold-note" data-never-pro>' + escHtml(foldedOutside + ' ' + (foldedOutside === 1 ? 'is' : 'are') + ' not in your selection') + '</span>' : ''),
            bodyHtml: '<div class="answer-sources-list">' + chips + '</div>',
          }, map)
        : (chips ? '<div class="answer-sources-list">' + chips + '</div>' : '')) +
      more + (map && typeof map.after === 'string' ? map.after : '') +
      (map && typeof map.keyHtml === 'string' ? map.keyHtml : '') +
      (legend ? '<div class="answer-legend" aria-hidden="true">' + legend + '</div>' : '') +
      mentionsHtml +
    '</section>'
  );
}
