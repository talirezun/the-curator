/**
 * shared/cited-path.js — THE ONE RULE for which wiki page a cited string names
 * (2026-12-07). PURE, no DOM, no imports: the browser (shared/answer.js, the
 * Sources list and its "unverified mention" line) and the server
 * (src/brain/chat.js buildCitedPages / buildCitationTitles / citedPagesOnDisk)
 * import this same file, so the two can never disagree about a citation.
 *
 * WHY. A model cites `[source: path]`, and the path is not always the path:
 * on a real answer it wrote `summaries/summaries/the-…-key-facts-….md`, the
 * folder twice, and the Sources line called a page that exists "1 unverified
 * mention — not a wiki page". The page was real; only its spelling was off.
 *
 *   resolveCitedPath(raw, isPage, pagePaths?) → the page's path, or null
 *     `isPage(path)` says whether a path is a page; `pagePaths` (optional, an
 *     iterable of every page path known) lets a BARE name (`the-slug`,
 *     `the-slug.md`) resolve when exactly ONE page has that file name.
 *     Tried in order, the first that is a page wins:
 *       1. the string as written;
 *       2. with `.md` added (a model often drops it) — only for a string with
 *          a folder, never for a word like "catalogue";
 *       3. without a leading `./`, `/` or `wiki/`, and with a REPEATED folder
 *          prefix collapsed to its last folder (`summaries/summaries/x.md` →
 *          `summaries/x.md`, `entities/concepts/x.md` → `concepts/x.md`),
 *          each with and without `.md`;
 *       4. a bare name, by file name, when exactly one page in entities/,
 *          concepts/ or summaries/ has it.
 *     Never a guess between two pages: an ambiguous bare name stays a mention.
 */
const FOLDERS = /^(?:(?:entities|concepts|summaries)\/)+/;

function variants(raw) {
  const out = [];
  const add = (s) => { if (s && !out.includes(s)) out.push(s); };
  const withMd = (s) => { add(s); if (!/\.md$/i.test(s) && (s.indexOf('/') !== -1)) add(s + '.md'); };
  const s = String(raw == null ? '' : raw).trim();
  if (!s || s.length > 512) return out;
  withMd(s);
  let t = s.replace(/^\.?\/+/, '').replace(/^wiki\//, '');
  const m = t.match(FOLDERS);
  if (m) {
    const segs = m[0].split('/').filter(Boolean);
    t = segs[segs.length - 1] + '/' + t.slice(m[0].length);
  }
  withMd(t);
  return out;
}

export function resolveCitedPath(raw, isPage, pagePaths) {
  if (typeof isPage !== 'function') return null;
  const tries = variants(raw);
  for (const v of tries) if (isPage(v)) return v;
  // A bare name: no folder at all (after the clean-up above).
  const last = tries[tries.length - 1];
  if (!last || last.indexOf('/') !== -1 || !pagePaths) return null;
  const name = /\.md$/i.test(last) ? last : last + '.md';
  if (/\s/.test(name)) return null;
  let found = null;
  for (const p of pagePaths) {
    if (typeof p !== 'string') continue;
    if (!/^(?:entities|concepts|summaries)\//.test(p)) continue;   // a page folder only (never index.md / log.md)
    if (p.split('/').pop() === name) {
      if (found !== null && found !== p) return null;   // two pages: never guess
      found = p;
    }
  }
  return found !== null && isPage(found) ? found : null;
}

// ── A MARKDOWN LINK THAT NAMES A PAGE READ FOR THIS ANSWER (2026-12-08) ──
// A model asked for `[source: path]` sometimes writes `[Title](path)` instead
// (Flash Lite on a recent ask: five links, "15 pages read, 0 quoted", nothing
// numbered or lit). ONE rule, server and browser alike: a link counts as a
// citation of a page exactly when its target resolves (resolveCitedPath) to a
// page that was READ for this answer — then it is numbered, in the Sources and
// lit on the map like `[source: path]`. A link to a page that was not read, or
// to anything else, is not a citation (the text stays as written; a page-shaped
// target is an unverified mention in the browser).
//
// The pattern runs over raw text on the server and over HTML-escaped text in
// the browser; neither the label class nor the target class admits a character
// escaping touches (& < > " '), so the two see the same links. An image
// (`![alt](x)`) is not a link; a label never holds a bracket, so `[source: …]`
// and `[[wikilinks]]` are never read as one.
export const MD_LINK_SOURCE = '(?<!!)\\[([^\\[\\]\\n]{1,300})\\]\\(([^\\s()\\[\\]<>"\'&]{1,512})\\)';
export function mdLinkRe() { return new RegExp(MD_LINK_SOURCE, 'g'); }

/** The page-path part of a link target ('' for a URL, a mailto:, an anchor only). */
export function linkTargetPath(target) {
  const s = String(target == null ? '' : target).trim();
  if (!s || /^[a-z][a-z0-9+.-]*:/i.test(s) || s.startsWith('//')) return '';
  const cut = s.replace(/[#?].*$/, '');
  return cut;
}

/** True when a link's label is the `source:` form, never read as a link. */
export function isSourceLabel(label) {
  return /^\s*source\s*:/i.test(String(label == null ? '' : label));
}

/**
 * The page a link target names when that page was READ (or null).
 *   isRead(path) — was this page read for the answer
 *   readPaths    — the pages read (a bare name resolves among them only)
 */
export function resolveLinkedReadPage(target, isRead, readPaths) {
  const p = linkTargetPath(target);
  if (!p) return null;
  return resolveCitedPath(p, isRead, readPaths);
}

/** Every link target in a raw answer (server side): [{ label, target }]. */
export function markdownLinks(text) {
  const out = [];
  const s = String(text == null ? '' : text);
  for (const m of s.matchAll(mdLinkRe())) {
    if (isSourceLabel(m[1])) continue;
    out.push({ label: m[1], target: m[2] });
  }
  return out;
}
