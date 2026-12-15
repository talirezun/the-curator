/**
 * src/brain/page-path.js — THE ONE SPELLING OF A PAGE'S PATH (v4.19.0).
 *
 * A wiki page is named, everywhere inside the app, by its path inside `wiki/`
 * with FORWARD SLASHES: `entities/the-page.md`. That string is the page's
 * identity. A model cites it, a conversation records it, the map, the link
 * index, Wiki health and the MCP all look pages up by it.
 *
 * `path.relative` does not give that string on Windows: it answers
 * `entities\the-page.md`. Until v4.18.1 `readWikiPages` and the link index
 * handed it out as it came, so in Ask on Windows no cited page was ever found
 * ("no wiki page · 14 unverified mentions") and no page had a backlink.
 *
 *   relPathOf(root, abs)    the path of a file inside a folder, with `/` on
 *                           every system. Use it, never a bare path.relative,
 *                           for any path that is compared, kept, sent or shown
 *                           (scripts/test-page-path.js refuses the next one).
 *   readSavedPagePath(p)    a path that was SAVED: a Windows install up to
 *                           v4.18.1 wrote `entities\the-page.md` into its
 *                           conversations and its health dismissals.
 *
 * Neither is a security check, and neither makes one unnecessary: a path from
 * outside still goes through resolveInsideWiki / resolveInsideBase, which
 * judge it as it came. PURE, no file is read.
 */
import path from 'path';

/** On macOS and Linux this IS path.relative: a `\` in a file name stays. */
export function relPathOf(root, abs) {
  return path.relative(root, abs).split(path.sep).join('/');
}

/**
 * A saved page path with `/`. Only a path that can be nothing but a Windows
 * one is changed: it has a `\` and no `/`, and no segment is empty, `.` or
 * `..` (those, and a drive letter, come back as they were and no page has that
 * name, so a `\` can never become a way out of the wiki).
 */
export function readSavedPagePath(p) {
  if (typeof p !== 'string' || !p.includes('\\') || p.includes('/')) return p;
  const segs = p.split('\\');
  if (segs.some((s) => s === '' || s === '.' || s === '..' || s.includes(':'))) return p;
  return segs.join('/');
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const each = (list) => (Array.isArray(list) ? list.map(readSavedPagePath) : list);
const keysOf = (o) => (isObject(o) ? Object.fromEntries(Object.entries(o).map(([k, v]) => [readSavedPagePath(k), v])) : o);
const rows = (list) => (Array.isArray(list)
  ? list.map((x) => (isObject(x) && typeof x.path === 'string' ? { ...x, path: readSavedPagePath(x.path) } : x)) : list);

/**
 * A saved answer, with the paths a Windows install wrote into it put right. Any
 * other answer is returned AS IT IS (the same object).
 *
 * Its `citedPages` was decided against those paths, so it says "none" about
 * pages that exist. That verdict is left out: an answer without one is already
 * checked against the wiki when it is read (`citedPagesOnDisk`). The titles of
 * the pages it read were recorded rightly and stand in for the missing ones.
 */
export function readSavedAnswer(m) {
  if (!isObject(m) || m.role !== 'assistant' || !Array.isArray(m.readPaths)) return m;
  if (!m.readPaths.some((p) => readSavedPagePath(p) !== p)) return m;
  const { citedPages, ...out } = m;
  out.readPaths = each(m.readPaths);
  if (m.readTitles) out.readTitles = keysOf(m.readTitles);
  const titles = m.citationTitles || m.readTitles;
  if (titles) out.citationTitles = keysOf(titles);
  if (isObject(m.read) && m.read.leftOut) out.read = { ...m.read, leftOut: rows(m.read.leftOut) };
  if (isObject(m.pinned)) out.pinned = { ...m.pinned, outside: rows(m.pinned.outside) };
  return out;
}
