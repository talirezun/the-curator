// views/domain/health-model.js — what Your brain › Health SAYS, decided from the
// scan report (the "Your brain" redesign, owner decisions B-4 … B-8, 2026-12-02).
//
// DOM-FREE and import-free: scripts/test-your-brain-health.js runs every function
// here in plain Node. views/domains.js gathers its state (the report, the open
// duplicate pairs, the spelling batch) into these calls and views/domain/
// health-page.js draws the answers from the shared kit.
//
// ── B-4: THE RING COUNTS PAGES ───────────────────────────────────────────────
// The scan returns ISSUES per check, never a health score. The ring's figure is
// NEW and derived from the SAME report: every issue is attributed to the page(s)
// it names (`pagesOf`), a page in any choice counts in "choices", else a page in
// any free repair counts in "free", and the rest are "fine". Nothing here reads
// the disk or asks the server: it is arithmetic over what the scan said.
//
// A PAGE THAT CANNOT BE PLACED NEVER COUNTS AS FINE. The page-list check names
// only a sample of the pages missing from index.md (`sampleMissing`, ≤ 10); the
// rest are real pages with an open issue whose names the report does not carry.
// They are counted in their lane as UNPLACED and subtracted from "fine" (floored
// at 0). An unplaced page may also be one already counted by name, so the lane
// can over-count by that much — the honest direction: over-stating what needs a
// look costs a glance, calling a page fine that is not costs the user's trust.
// An issue whose shape names no page at all counts one unplaced page the same way.

/** The checks one scan runs (src/brain/health.js scanWiki), in its own order. */
export const HEALTH_CHECKS = Object.freeze([
  'brokenLinks', 'orphans', 'folderPrefixLinks', 'crossFolderDupes',
  'hyphenVariants', 'missingBacklinks', 'summaryLinkSections', 'indexDrift',
]);

/** The free repair types, in the order /fix-all-safe runs them, WITHOUT the two
 *  that delete a page. "Repair N pages · free" calls these and only these. */
export const FREE_REPAIR_TYPES = Object.freeze(['folderPrefixLinks', 'missingBacklinks', 'brokenLinks', 'summaryLinkSections']);

/** The two scan types whose fix MERGES two pages and DELETES one. Never free. */
export const DELETING_TYPES = Object.freeze(['crossFolderDupes', 'hyphenVariants']);

const list = (report, type) => (report && Array.isArray(report[type]) ? report[type] : []);
const whole = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);

/** One page's identity: folder/name, no `.md`, forward slashes. '' when none. */
export function pageKey(p) {
  if (typeof p !== 'string') return '';
  const t = p.trim().replace(/\\/g, '/').replace(/^\.?\/+/, '').replace(/\.md$/i, '');
  return t;
}

/** A broken link with a known target is a FREE repair; without one it is a choice. */
export function isFreeIssue(type, issue) {
  if (type === 'brokenLinks') return !!(issue && issue.suggestedTarget);
  return FREE_REPAIR_TYPES.indexOf(type) !== -1;
}

/**
 * THE PAGES ONE ISSUE NAMES (B-4's attribution, one rule per check):
 *   brokenLinks / folderPrefixLinks → the page the link is written on (sourceFile)
 *   orphans                         → the page nothing links to (path)
 *   missingBacklinks                → the page MISSING the link back (entity)
 *   summaryLinkSections             → the summary (summary)
 *   crossFolderDupes                → both pages (keep + remove)
 *   hyphenVariants                  → every page of the group (entity stems)
 *   a duplicate pair                → both pages
 * Returns [] when the issue names no page (it is then counted unplaced).
 */
export function pagesOf(type, issue) {
  const i = issue || {};
  const one = (p) => { const k = pageKey(p); return k ? [k] : []; };
  switch (type) {
    case 'brokenLinks':
    case 'folderPrefixLinks': return one(i.sourceFile);
    case 'orphans': return one(i.path);
    case 'missingBacklinks': return one(i.entity);
    case 'summaryLinkSections': return one(i.summary);
    case 'crossFolderDupes': return one(i.keep).concat(one(i.remove));
    case 'hyphenVariants': return (Array.isArray(i.files) ? i.files : [])
      .map((f) => pageKey(/\//.test(String(f)) ? f : 'entities/' + f)).filter(Boolean);
    case 'pair': {
      const a = i.keepFolder && i.keepSlug ? pageKey(i.keepFolder + '/' + i.keepSlug) : '';
      const b = i.removeFolder && i.removeSlug ? pageKey(i.removeFolder + '/' + i.removeSlug) : '';
      return [a, b].filter(Boolean);
    }
    default: return [];
  }
}

/** The page-list check: the pages it names, and how many it cannot name. */
export function indexDriftPages(report) {
  const d = Array.isArray(report && report.indexDrift) ? report.indexDrift[0] : null;
  if (!d) return { named: [], unplaced: 0, missing: 0, stale: 0 };
  const named = (Array.isArray(d.sampleMissing) ? d.sampleMissing : []).map(pageKey).filter(Boolean);
  const missing = whole(d.missing);
  return { named, unplaced: Math.max(0, missing - named.length), missing, stale: whole(d.stale) };
}

/** Distinct pages over a list of issues of one type. */
export function distinctPages(type, issues) {
  const s = new Set();
  let unplaced = 0;
  for (const it of issues || []) {
    const ps = pagesOf(type, it);
    if (!ps.length) unplaced++;
    for (const p of ps) s.add(p);
  }
  return { pages: s, unplaced };
}

/** How many pages "Repair N pages · free" touches: the free types only. */
export function freeRepairScope(report) {
  const s = new Set();
  let unplaced = 0;
  const types = [];
  for (const t of FREE_REPAIR_TYPES) {
    const issues = list(report, t).filter((i) => isFreeIssue(t, i));
    if (!issues.length) continue;
    types.push(t);
    const d = distinctPages(t, issues);
    for (const p of d.pages) s.add(p);
    unplaced += d.unplaced;
  }
  return { types, pages: s.size + unplaced };
}

// ── THE ONE LIST (B-5) ───────────────────────────────────────────────────────
// Every row: an icon, a title, a reason line WITH ITS OWN UNITS, one button
// (or none), and a › into the drawer. Free repairs first, then Your choices,
// then Not checked yet, then the two quiet rows (B-7). One unit per number.

const n = (v) => Number(v || 0).toLocaleString('en-US');
const pages = (v) => n(v) + (Number(v) === 1 ? ' page' : ' pages');
const links = (v) => n(v) + (Number(v) === 1 ? ' link' : ' links');

/** The free lane's rows, in order. Each: { key, type, title, reason, pages, icon, issues }. */
export function freeRows(report) {
  const rows = [];
  const add = (key, type, title, icon, issues, reasonOf) => {
    if (!issues.length) return;
    const d = distinctPages(type, issues);
    const p = d.pages.size + d.unplaced;
    rows.push({ key, type, title, icon, issues, pages: p, units: issues.length, reason: reasonOf(p, issues) });
  };
  add('missingBacklinks', 'missingBacklinks', 'Pages missing a link back', 'link', list(report, 'missingBacklinks'),
    (p, is) => pages(p) + (is.length !== p ? ' · ' + links(is.length) + ' to add' : ''));
  add('folderPrefixLinks', 'folderPrefixLinks', 'Links written with a folder name', 'link', list(report, 'folderPrefixLinks'),
    (p, is) => pages(p) + ' · ' + links(is.length));
  add('summaryLinkSections', 'summaryLinkSections', 'Summaries with untidy link lists', 'page', list(report, 'summaryLinkSections'),
    (p) => pages(p) + ' · no link is removed');
  add('brokenLinks', 'brokenLinks', 'Broken links with a known target', 'link', list(report, 'brokenLinks').filter((i) => i.suggestedTarget),
    (p, is) => pages(p) + ' · ' + links(is.length));
  const drift = indexDriftPages(report);
  const d = Array.isArray(report && report.indexDrift) ? report.indexDrift[0] : null;
  if (d) {
    const reason = drift.missing > 0
      ? pages(drift.missing) + ' missing from it' + (drift.stale ? ' · ' + n(drift.stale) + (drift.stale === 1 ? ' row' : ' rows') + ' with no page' : '') + ' · rebuilt on its own, after a preview'
      : (drift.stale ? n(drift.stale) + (drift.stale === 1 ? ' row' : ' rows') + ' with no page'
        : n(whole(d.duplicates) + whole(d.repointable)) + ((whole(d.duplicates) + whole(d.repointable)) === 1 ? ' row' : ' rows') + ' to tidy') + ' · rebuilt on its own, after a preview';
    rows.push({ key: 'indexDrift', type: 'indexDrift', title: 'The page list is out of date', icon: 'page', issues: [d], pages: drift.missing, units: drift.missing || drift.stale, reason, preview: true });
  }
  return rows;
}

/**
 * The choices, in order: pairs, spelling batch, same name in two folders,
 * nearly the same name, pages nothing links to, links to pages that don't exist.
 *   o.pairs        the open duplicate pairs (the AI's, not settled)
 *   o.walkWaiting  pages a family walk still holds
 *   o.batch        the spelling-variant pairs the batch merge would take
 */
export function choiceRows(report, o) {
  const opts = o || {};
  const rows = [];
  const pairs = Array.isArray(opts.pairs) ? opts.pairs : [];
  const waiting = pairs.length + whole(opts.walkWaiting);
  if (waiting > 0) {
    const d = distinctPages('pair', pairs);
    const first = pairs[0];
    const names = pairs.length === 1 && first ? first.keepSlug + ' ↔ ' + first.removeSlug + ' · ' : (pairs.length > 1 ? n(pairs.length) + ' pairs · ' : '');
    const p = d.pages.size || 2;
    rows.push({ key: 'duplicates', kind: 'pairs', title: pairs.length > 1 ? 'Pages that may be the same' : 'Two pages may be the same', icon: 'merge',
      pages: p, units: Math.max(1, pairs.length), reason: names + pages(p), deletes: pairs.length > 1 ? 'merging deletes 1 page per pair' : 'merging deletes 1 page',
      button: 'review' });
  }
  const batch = Array.isArray(opts.batch) ? opts.batch : [];
  if (batch.length) {
    const d = distinctPages('pair', batch);
    rows.push({ key: 'spelling', kind: 'spelling', title: 'Spelling variants', icon: 'merge', pages: d.pages.size, units: batch.length,
      reason: n(batch.length) + (batch.length === 1 ? ' pair' : ' pairs') + ' · ' + pages(d.pages.size), deletes: 'merging deletes ' + pages(batch.length), button: 'drawer' });
  }
  const cross = list(report, 'crossFolderDupes');
  if (cross.length) {
    const d = distinctPages('crossFolderDupes', cross);
    rows.push({ key: 'crossFolderDupes', kind: 'deleting', type: 'crossFolderDupes', title: 'Same name in two folders', icon: 'merge', pages: d.pages.size, units: cross.length,
      reason: pages(d.pages.size) + ' · ' + n(cross.length) + (cross.length === 1 ? ' pair' : ' pairs'), deletes: 'merging deletes ' + pages(cross.length), button: 'drawer' });
  }
  const hyphen = list(report, 'hyphenVariants');
  if (hyphen.length) {
    const d = distinctPages('hyphenVariants', hyphen);
    const del = hyphen.reduce((s, i) => s + (Array.isArray(i && i.files) ? Math.max(0, i.files.length - 1) : 1), 0);
    rows.push({ key: 'hyphenVariants', kind: 'deleting', type: 'hyphenVariants', title: 'Nearly the same name', icon: 'merge', pages: d.pages.size, units: hyphen.length,
      reason: pages(d.pages.size) + ' · ' + n(hyphen.length) + (hyphen.length === 1 ? ' group' : ' groups'), deletes: 'merging deletes ' + pages(del), button: 'drawer' });
  }
  const orphans = list(report, 'orphans');
  if (orphans.length) {
    const d = distinctPages('orphans', orphans);
    const p = d.pages.size + d.unplaced;
    rows.push({ key: 'orphans', kind: 'ai', type: 'orphans', action: 'orphans', title: n(p) + (p === 1 ? ' page nothing links to' : ' pages nothing links to'), icon: 'page',
      pages: p, units: orphans.length, reason: 'keep ' + (p === 1 ? 'it' : 'them') + ', or let the AI suggest links', button: 'ai', aiLabel: 'Suggest links' });
  }
  const broken = list(report, 'brokenLinks').filter((i) => !i.suggestedTarget);
  if (broken.length) {
    const d = distinctPages('brokenLinks', broken);
    const p = d.pages.size + d.unplaced;
    rows.push({ key: 'brokenLinksOpen', kind: 'ai', type: 'brokenLinks', action: 'brokenLinks',
      title: n(broken.length) + (broken.length === 1 ? ' link points to a page that doesn’t exist' : ' links point to pages that don’t exist'), icon: 'link',
      pages: p, units: broken.length, reason: 'on ' + pages(p) + ' · leave ' + (broken.length === 1 ? 'it' : 'them') + ', or let the AI find targets', button: 'ai', aiLabel: 'Find targets' });
  }
  return rows;
}

/**
 * B-4: THE TALLY. `total` is the scan's page count (entities + concepts +
 * summaries). Returns { total, fine, free, choices, unplaced: { free, choices },
 * freeRows, choiceRows } — rows counted per lane, pages per state.
 */
export function healthTally(report, o) {
  const opts = o || {};
  const c = (report && report.counts) || {};
  const total = whole(c.entities) + whole(c.concepts) + whole(c.summaries);
  const freeSet = new Set();
  const choiceSet = new Set();
  let unFree = 0;
  let unChoice = 0;
  for (const t of HEALTH_CHECKS) {
    if (t === 'indexDrift') continue;
    for (const issue of list(report, t)) {
      const ps = pagesOf(t, issue);
      const free = isFreeIssue(t, issue);
      if (!ps.length) { if (free) unFree++; else unChoice++; continue; }
      for (const p of ps) (free ? freeSet : choiceSet).add(p);
    }
  }
  const drift = indexDriftPages(report);
  for (const p of drift.named) freeSet.add(p);
  unFree += drift.unplaced;
  for (const pair of Array.isArray(opts.pairs) ? opts.pairs : []) for (const p of pagesOf('pair', pair)) choiceSet.add(p);
  for (const pair of Array.isArray(opts.batch) ? opts.batch : []) for (const p of pagesOf('pair', pair)) choiceSet.add(p);
  unChoice += whole(opts.walkWaiting);
  // A page in any choice counts there; free only when it is in no choice.
  for (const p of choiceSet) freeSet.delete(p);
  let choices = choiceSet.size + unChoice;
  let free = freeSet.size + unFree;
  // Floored at 0: an unplaced page may be one already counted by name. And never
  // more pages than the wiki has: when the unplaced pages push past the total they
  // overlapped named ones, so the free lane takes only what is left after choices
  // (choices first — they are the ones that need you). A report with no page counts
  // (total 0) is drawn as it is.
  if (total > 0) {
    choices = Math.min(choices, total);
    free = Math.min(free, total - choices);
  }
  const fine = Math.max(0, total - choices - free);
  const fr = freeRows(report);
  const cr = choiceRows(report, opts);
  return {
    total, fine, free, choices,
    unplaced: { free: unFree, choices: unChoice },
    freeRows: fr.length, choiceRows: cr.length,
  };
}

/** The ring's legend, one unit per number (F1). Lines with nothing are left out,
 *  except "pages fine", which is always said. */
export function ringLegend(t) {
  const lines = [{ seg: 'healthy', value: t.fine, text: t.fine === 1 ? 'page fine' : 'pages fine' }];
  if (t.free > 0) lines.push({ seg: 'free', value: t.free, text: (t.free === 1 ? 'page' : 'pages') + ' in ' + n(t.freeRows) + (t.freeRows === 1 ? ' free repair' : ' free repairs') });
  if (t.choices > 0) lines.push({ seg: 'choice', value: t.choices, text: (t.choices === 1 ? 'page' : 'pages') + ' in ' + n(t.choiceRows) + (t.choiceRows === 1 ? ' choice' : ' choices') });
  return lines;
}

/**
 * B-6: THE ONE PRIMARY, strictly P7-10. While any choice waits, the FIRST
 * choice's button; with no choice, Repair N pages · free; with nothing to do,
 * none (never invent one). A read-only mirror has no buttons, so no primary.
 * Returns 'choice:<key>' | 'repair' | null.
 */
export function healthPrimary(o) {
  const opts = o || {};
  if (opts.readonly) return null;
  const choices = Array.isArray(opts.choiceRows) ? opts.choiceRows : [];
  if (choices.length) return 'choice:' + choices[0].key;
  if (opts.repairPages > 0) return 'repair';
  return null;
}

/** Pro's Affects column, with its units: "9 pages", "4 pages · 4 links", "2 pages · 1 pair". */
export function affectsText(row) {
  if (!row) return '';
  const p = pages(row.pages);
  switch (row.key) {
    case 'folderPrefixLinks':
    case 'brokenLinks':
    case 'brokenLinksOpen': return p + ' · ' + links(row.units);
    case 'duplicates':
    case 'spelling':
    case 'crossFolderDupes': return p + ' · ' + n(row.units) + (row.units === 1 ? ' pair' : ' pairs');
    case 'hyphenVariants': return p + ' · ' + n(row.units) + (row.units === 1 ? ' group' : ' groups');
    default: return p;
  }
}

/** Which Recent-changes `kind`s are a check's own repairs (Pro's Last time). */
export const CHANGE_KINDS_OF = Object.freeze({
  missingBacklinks: ['missingBacklinks', 'fixAllSafe'],
  folderPrefixLinks: ['folderPrefixLinks', 'fixAllSafe'],
  summaryLinkSections: ['summaryLinkSections', 'fixAllSafe'],
  brokenLinks: ['brokenLinks', 'fixAllSafe', 'brokenLinksPlan'],
  brokenLinksOpen: ['brokenLinksPlan'],
  indexDrift: ['indexRebuild'],
  duplicates: ['semanticDupe', 'semanticBatch', 'semanticPair'],
  spelling: ['semanticBatch'],
  crossFolderDupes: ['crossFolderDupes', 'fixAllSafe'],
  hyphenVariants: ['hyphenVariants', 'fixAllSafe'],
  orphans: ['orphanRescue'],
});

/** Pro's Last time for one check: the newest Recent change of its kind on THIS
 *  computer ({ at, verb }) or null ("—"): no record, no claim. */
export function lastTimeOf(key, changes) {
  const kinds = CHANGE_KINDS_OF[key] || [];
  let best = null;
  for (const c of Array.isArray(changes) ? changes : []) {
    if (!c || kinds.indexOf(c.kind) === -1 || typeof c.at !== 'string') continue;
    if (!best || c.at > best.at) best = c;
  }
  if (!best) return null;
  const merge = /^(semantic|crossFolder|hyphen)/.test(best.kind);
  return { at: best.at, verb: key === 'indexDrift' ? 'rebuilt' : (merge ? 'merged' : 'repaired') };
}
