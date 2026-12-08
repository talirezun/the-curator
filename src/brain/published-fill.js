/**
 * src/brain/published-fill.js — Wiki health's "Add publication dates" (F4 B,
 * 2026-12-07): a ONE-TIME fill of `published:` for summaries written before
 * ingest recorded it.
 *
 * Deterministic and free: no model. A summary is proposed when its own text
 * states, on a LABELLED line, when its source was published or written
 * ("- Published: April 23, 2026, by …", "- Written on the fourth of May,
 * 2026."), read by published-date.js statedDateInSummary. A SUPPLEMENT ("Fact
 * supplement to [[summaries/x]]") is never dated itself — pageDate gives it
 * its parent's date — but its stated date is the PARENT's publication date
 * (it was compiled from that article's text), so it is proposed for the one
 * parent it names, quoting the supplement's line. Every date found for one
 * page must agree, or the page is skipped as ambiguous.
 *
 * Never automatic: the user previews the list (page, date, the exact text),
 * presses, and the server writes only what the preview's `basis` names.
 * Each change is ONE inserted frontmatter line (`published: …`); every other
 * byte is checked unchanged before the write. Every file is copied first
 * (withHealthUndo), so Wiki health › Recent changes undoes the fill for 30
 * days, all or nothing. A read-only mirror (`shared-*`, `readonly: true`) is
 * refused. Never writes stdout.
 */
import path from 'path';
import { createHash } from 'crypto';
import { readdir, readFile, lstat } from 'fs/promises';
import { listDomains, wikiPath, isDomainReadonly } from './files.js';
import { parseFrontmatter, resolveInsideWiki } from './wiki-read.js';
import { statedDateInSummary } from './published-date.js';
import { supplementParents, readLogFirstDates } from './chat-recency.js';
import { localDateStamp } from './local-date.js';
import { writeFileAtomic } from './atomic-write.js';
import { withHealthUndo, undoHealthChange, discardUndoneChange } from './health-undo.js';
import { isDomainActive } from './write-registry.js';

const sha256 = (x) => createHash('sha256').update(x).digest('hex');

function isMirror(domain) { return typeof domain === 'string' && domain.startsWith('shared-'); }

const TOP_KEY = /^[A-Za-z_][A-Za-z0-9_-]*\s*:/;

/** The front matter's own `published:` key, in any case, BOM or not. */
export function hasPublishedKey(text) {
  if (typeof text !== 'string') return false;
  const t = text.replace(/^\uFEFF/, '');
  const m = t.match(/^---\r?\n/);
  if (!m) return false;
  const lines = t.split('\n');
  for (let i = 1; i < lines.length; i++) {
    const l = lines[i].replace(/\r$/, '');
    if (l === '---') return false;
    if (/^published\s*:/i.test(l)) return true;
  }
  return false;
}

/**
 * Insert `published: <date>` into a page's frontmatter: after its `date:`
 * entry, else after `source:`, else before the closing `---`. "After" means
 * after the WHOLE entry: a value that goes on over further lines (a list, a
 * block scalar, a multi-line quoted string) is never split; the line goes at
 * the next top-level key, comment or the closing `---`. A leading BOM is kept.
 * Returns the new text, or null when the page has no (closed) frontmatter,
 * already records `published` (any case), or the result would differ from the
 * input by anything but that one line.
 */
export function insertPublishedLine(text, date) {
  if (typeof text !== 'string' || typeof date !== 'string') return null;
  const bom = text.startsWith('\uFEFF') ? '\uFEFF' : '';
  const t = text.slice(bom.length);
  const m = t.match(/^---(\r?\n)/);
  if (!m) return null;
  const eol = m[1];
  const lines = t.split('\n');
  let close = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].replace(/\r$/, '') === '---') { close = i; break; }
  }
  if (close < 0) return null;
  const fm = lines.slice(1, close).map((l) => l.replace(/\r$/, ''));
  if (fm.some((l) => /^published\s*:/i.test(l))) return null;
  const at = (re) => { let k = -1; fm.forEach((l, i) => { if (re.test(l)) k = i; }); return k; };
  let after = at(/^date\s*:/i);
  if (after < 0) after = at(/^source\s*:/i);
  let insertAt = close;                                       // index in `lines`
  if (after >= 0) {
    let j = after + 1;
    while (j < fm.length && !TOP_KEY.test(fm[j]) && !/^#/.test(fm[j])) j++;
    insertAt = j + 1;                                         // fm[j] is lines[j + 1]
  }
  const newLine = `published: ${date}` + (eol === '\r\n' ? '\r' : '');
  const out = [...lines.slice(0, insertAt), newLine, ...lines.slice(insertAt)].join('\n');
  // Guard: exactly one line more, and removing it gives the input back.
  const b = out.split('\n');
  if (b.length !== lines.length + 1) return null;
  if ([...b.slice(0, insertAt), ...b.slice(insertAt + 1)].join('\n') !== t) return null;
  return bom + out;
}

/** A page's body after its front matter (a BOM never hides the front matter). */
function bodyOf(text) { return parseFrontmatter(text.replace(/^\uFEFF/, '')).body; }

async function readSummaries(domain) {
  const wiki = wikiPath(domain);
  const dir = path.join(wiki, 'summaries');
  let names;
  try { names = await readdir(dir); } catch { return { pages: [], outside: [] }; }
  const pages = [];
  const outside = [];
  for (const n of names.sort()) {
    if (!n.endsWith('.md') || n.startsWith('.')) continue;
    const rel = 'summaries/' + n;
    // The one containment every Health write goes through: a page whose REAL
    // path (a linked folder or file) is outside the wiki is never read or written.
    const abs = resolveInsideWiki(wiki, rel);
    if (!abs) { outside.push(rel); continue; }
    try {
      const st = await lstat(abs);
      if (!st.isFile()) continue;                 // never through a link
      pages.push({ path: rel, abs, text: await readFile(abs, 'utf8') });
    } catch { /* unreadable: not proposed */ }
  }
  return { pages, outside };
}

/**
 * The plan for ONE domain:
 *   { domain, items: [{ path, date, text, from }], skipped: [{ path, reason, lines? }],
 *     count, fixable, basis }
 * `items` are what Fix writes; `from` is the page the quoted `text` is on
 * (the page itself, or a supplement of it).
 */
export async function planPublishedDates(domain, { today = localDateStamp(), ignoreBusy = false } = {}) {
  const all = await listDomains();
  if (!all.includes(domain)) {
    const e = new Error('No domain by that name.'); e.status = 404; e.code = 'unknown-domain'; throw e;
  }
  if (isMirror(domain) || await isDomainReadonly(domain)) {
    const e = new Error('A shared brain\'s copy is read-only here; nothing is dated in it.'); e.status = 409; e.code = 'read-only'; throw e;
  }
  const { pages: sums, outside } = await readSummaries(domain);
  let log = new Map();
  try { log = readLogFirstDates(await readFile(path.join(wikiPath(domain), 'log.md'), 'utf8')); } catch { /* no log */ }
  const byPath = new Map(sums.map((s) => [s.path, s]));
  const paths = new Set(byPath.keys());
  const evidence = new Map();     // target path → [{date, text, from}]
  const ambiguous = new Map();    // target path → lines
  const push = (target, ev) => { if (!evidence.has(target)) evidence.set(target, []); evidence.get(target).push(ev); };
  for (const s of sums) {
    const body = bodyOf(s.text);
    const parents = supplementParents(s.text, paths).filter((p) => p !== s.path);
    const logged = log.get(s.path);
    // A saved chat answer quotes other pages' dates; it is not a source.
    if (!parents.length && logged && logged.kind === 'compile') continue;
    const target = parents.length === 1 ? parents[0] : parents.length ? null : s.path;
    if (target === null) continue;                // a supplement of several: whose date?
    if (parents.length === 0 && hasPublishedKey(s.text)) continue;
    const r = statedDateInSummary(body, { today });
    if (!r) continue;
    if (r.ambiguous) { ambiguous.set(target, [...(ambiguous.get(target) || []), ...r.lines]); continue; }
    push(target, { date: r.date, text: r.text.replace(/^[-*+]\s+/, ''), from: s.path });
  }
  const items = [];
  const skipped = [];
  const busy = !ignoreBusy && isDomainActive(domain);
  const keys = [];
  for (const rel of outside) skipped.push({ path: rel, reason: 'outside-wiki' });
  for (const target of [...new Set([...evidence.keys(), ...ambiguous.keys()])].sort()) {
    const page = byPath.get(target);
    if (!page) continue;
    if (supplementParents(page.text, paths).some((p) => p !== target)) continue;   // a supplement is never dated itself
    if (hasPublishedKey(page.text)) continue;   // already dated
    const evs = evidence.get(target) || [];
    if (ambiguous.has(target)) { skipped.push({ path: target, reason: 'ambiguous', lines: ambiguous.get(target) }); continue; }
    // every date for one page agrees (one may only add precision to another)
    let best = evs[0];
    let clash = false;
    for (const e of evs.slice(1)) {
      if (e.date === best.date || best.date.startsWith(e.date + '-')) continue;
      if (e.date.startsWith(best.date + '-')) { best = e; continue; }
      clash = true;
    }
    if (clash) { skipped.push({ path: target, reason: 'ambiguous', lines: evs.map((e) => e.text) }); continue; }
    if (insertPublishedLine(page.text, best.date) === null) { skipped.push({ path: target, reason: 'no-frontmatter' }); continue; }
    if (busy) { skipped.push({ path: target, reason: 'domain-busy' }); continue; }
    items.push({ path: target, date: best.date, text: best.text, from: best.from });
    keys.push([target, sha256(page.text), best.date].join('\u0000'));
  }
  const basis = 'pd-' + sha256(domain + '\u0001' + keys.join('\u0001')).slice(0, 40);
  return { domain, items, skipped, count: items.length + skipped.length, fixable: items.length, basis, _shas: new Map(items.map((i) => [i.path, sha256(byPath.get(i.path).text)])) };
}

/** The route's public shape of a plan. */
export function publicPublishedPlan(plan) {
  const { _shas, ...rest } = plan;
  return rest;
}

/**
 * The plan narrowed to what the person kept ticked: every item except those
 * whose path is in `skip`. Returns null when `skip` names a page that is not an
 * item of this plan (the list moved since the preview). The basis still names
 * the whole previewed list, so a moved page is refused before this is called.
 */
export function chooseItems(plan, skip) {
  const drop = new Set(Array.isArray(skip) ? skip : []);
  const have = new Set(plan.items.map((i) => i.path));
  for (const p of drop) if (!have.has(p)) return null;
  return { ...plan, items: plan.items.filter((i) => !drop.has(i.path)), fixable: plan.items.length - drop.size };
}

/** How many summaries the fill would date (the Health tab's quiet row); null when unknown, 0 for a mirror. */
export async function countUndatedStated(domain) {
  try { return (await planPublishedDates(domain, { ignoreBusy: true })).fixable; }
  catch (err) { return err && err.code === 'read-only' ? 0 : null; }
}

/**
 * Write the plan's items inside ONE Health undo record. The caller holds the
 * domain's write registration and lock and has checked the basis. A page that
 * changed since the plan was read is refused and the whole fill put back.
 */
export async function applyPublishedDates(domain, plan) {
  let added = 0;
  const run = async () => {
    for (const it of plan.items) {
      const abs = resolveInsideWiki(wikiPath(domain), it.path);
      if (!abs) { const e = new Error(`"${it.path}" is not inside the knowledge folder.`); e.code = 'changed'; throw e; }
      const text = await readFile(abs, 'utf8');
      if (sha256(text) !== plan._shas.get(it.path)) {
        const e = new Error(`"${it.path}" changed since the preview.`); e.code = 'changed'; throw e;
      }
      const out = insertPublishedLine(text, it.date);
      if (out === null) { const e = new Error(`"${it.path}" could not take the date without changing anything else.`); e.code = 'changed'; throw e; }
      await writeFileAtomic(abs, out, 'utf8');
      added++;
    }
    return { added };
  };
  const meta = {
    kind: 'published-dates',
    title: () => `Added ${added} publication date${added === 1 ? '' : 's'}`,
  };
  try {
    const result = await withHealthUndo(domain, meta, run);
    return { added, undo: result && result.undo ? { domain, id: result.undo.id } : null };
  } catch (err) {
    if (err && err.undo && err.undo.id) {
      try {
        await undoHealthChange(domain, err.undo.id);
        await discardUndoneChange(domain, err.undo.id).catch(() => false);
        err.rolledBack = true;
      } catch (e2) { console.error('[published-fill] could not put a failed fill back:', e2.message); err.undoFailed = true; }
    }
    throw err;
  }
}
