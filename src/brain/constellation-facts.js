/**
 * src/brain/constellation-facts.js — the map's per-page facts for Layers
 * (Constellation CN-25, 2026-12-06): "Added recently" and "Nothing links here".
 * PURE over the reader's link-index entries (wiki-read.js readWikiLinkIndex:
 * `{ relPath, folder, slug, created, healthLinks, … }`); routes/constellation.js
 * GET /:domain/facts reads the index and calls these. No file is read here.
 *
 *   factsFromEntries(entries) → { created: { '<path>': 'YYYY-MM-DD' }, undated, malformed, orphans }
 *       over the map's pages (a depth-1 .md in entities/ concepts/ summaries/):
 *       `created` ONLY from a front-matter `created:` that is a real calendar
 *       date (YYYY-MM-DD, optionally followed by a time) — never a file time;
 *       `undated` counts pages with none, `malformed` pages with one that is not a
 *       real date.
 *   healthOrphans(entries) → ['<path>'] — HEALTH's orphan rule (health.js
 *       scanWikiUncached), reimplemented and cross-checked against it by
 *       scripts/test-constellation-facts.js:
 *         · only entity and concept pages can be orphans (never a summary);
 *         · a link counts when it reaches an existing page — `[[folder/slug]]`
 *           that folder's page, a bare `[[slug]]` an entity or a concept;
 *         · incoming links are keyed by the BARE slug, so `[[summaries/x]]`
 *           also counts as a link into `entities/x` (Health's collision);
 *         · a self-link COUNTS as a link in (the map's graph does not count it,
 *           so "Nothing links here" is NOT `linksIn === 0`);
 *         · links inside code do not count; sources under a dot-folder
 *           (.obsidian, .trash) are not scanned; index.md and log.md are not pages.
 *       Order: entities, then concepts, each by file name (code units).
 *       Known difference, documented: Health also follows a symlinked page that
 *       resolves inside the wiki; the reader's index skips every symlink.
 */

const CANON = new Set(['entities', 'concepts', 'summaries']);
const byCodeUnits = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Is this index entry one of the map's pages (a depth-1 .md in a canonical folder)? */
function isMapPage(e) {
  if (!e || typeof e.relPath !== 'string') return false;
  const parts = e.relPath.split(/[\\/]/);
  return parts.length === 2 && CANON.has(parts[0]) && /\.md$/i.test(parts[1]);
}
const posix = (p) => p.split('\\').join('/');

/** A front-matter value as a real calendar date 'YYYY-MM-DD', or null. */
export function realDate(v) {
  if (typeof v !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ]\d{2}:\d{2})/.exec(v.trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

export function healthOrphans(entries) {
  const list = Array.isArray(entries) ? entries : [];
  const slugs = { entities: new Set(), concepts: new Set(), summaries: new Set() };
  for (const e of list) {
    const rel = typeof e?.relPath === 'string' ? posix(e.relPath) : '';
    const parts = rel.split('/');
    // health.js listMd: a depth-1 name ending in ".md" (case-sensitive)
    if (parts.length === 2 && CANON.has(parts[0]) && parts[1].endsWith('.md')) slugs[parts[0]].add(parts[1].slice(0, -3));
  }
  const incoming = new Set();
  for (const e of list) {
    const rel = typeof e?.relPath === 'string' ? posix(e.relPath) : '';
    if (!rel || rel === 'index.md' || rel === 'log.md') continue;
    if (rel.split('/').some((seg) => seg.startsWith('.'))) continue;   // health.js walkMdFiles skips dot-folders
    const links = Array.isArray(e.healthLinks) ? e.healthLinks : (Array.isArray(e.links) ? e.links : []);
    for (const raw of links) {
      if (typeof raw !== 'string') continue;
      let target, exists = false;
      if (raw.includes('/')) {
        const [folder, slug] = raw.split('/');
        target = slug;
        if ((folder === 'summaries' && slugs.summaries.has(slug)) || (folder === 'entities' && slugs.entities.has(slug))
          || (folder === 'concepts' && slugs.concepts.has(slug))) exists = true;
      } else {
        target = raw;
        if (slugs.entities.has(raw) || slugs.concepts.has(raw)) exists = true;
      }
      if (exists) incoming.add(target);
    }
  }
  const out = [];
  for (const folder of ['entities', 'concepts']) {
    for (const slug of [...slugs[folder]].sort(byCodeUnits)) if (!incoming.has(slug)) out.push(`${folder}/${slug}.md`);
  }
  return out;
}

export function factsFromEntries(entries) {
  const created = {};
  let undated = 0;
  let malformed = 0;
  const pages = (Array.isArray(entries) ? entries : []).filter(isMapPage)
    .map((e) => ({ path: posix(e.relPath), created: e.created }))
    .sort((a, b) => byCodeUnits(a.path, b.path));
  for (const p of pages) {
    if (typeof p.created !== 'string' || !p.created.trim()) { undated++; continue; }
    const d = realDate(p.created);
    if (d) created[p.path] = d;
    else malformed++;
  }
  return { created, undated, malformed, orphans: healthOrphans(entries) };
}
