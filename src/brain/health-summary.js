/**
 * src/brain/health-summary.js — the LAST Wiki health scan per domain, kept
 * across restarts (v3.77).
 *
 * WHY. Until v3.77 a domain's health mark lived only in the Domains view's
 * session state, so after every restart each domain the user had not opened
 * yet showed the hollow "Health not checked yet" ring — even one scanned an
 * hour earlier. The scan itself is free and local; what was lost was only the
 * fact that it had happened and what it found.
 *
 * WHAT IS KEPT, per slug: `{count, scannedAt, logMark}` in one JSON file at
 * paths.js getHealthSummaryPath() — in the user-data dir, OUTSIDE domains/,
 * never synced (see that resolver for why).
 *
 *   · `count`     — open issues across the eight categories the Domains view
 *                   counts (HEALTH_ISSUE_KEYS, the view's HEALTH_CATEGORIES),
 *                   after dismissals, exactly as that scan reported them.
 *   · `scannedAt` — the report's own `scannedAt`: when the wiki was READ.
 *   · `logMark`   — the domain's wiki/log.md identity (mtime in ns + size)
 *                   at record time.
 *   · `choices`   — (fix round A, audit M2) the rows of Health's "Your
 *                   choices" this report alone gives (the view's own
 *                   choiceRows, health-model.js — ONE source): the figure
 *                   every ◆ for a domain counts (Home, the rail, the sidebar,
 *                   the domain header). Since v4.11.1 (REAUDIT minor 4) it
 *                   includes the remembered OPEN duplicate pairs (the AI's
 *                   and the spelling variants), as the open page counts them.
 *   · `free`      — the rows of Health's "Free repairs" (freeRows): never a
 *                   need; said in neutral words.
 *   An entry kept before `choices` was recorded is served without it, and
 *   the views read that as "not checked", never as a guess — unless its
 *   issue count is 0, which is certainly 0 choices and 0 free repairs.
 *
 * STALE, HONESTLY. Every write path that changes a wiki's content through the
 * app — ingest, compile (app and MCP), a sync pull — also touches log.md, so
 * a log.md whose identity differs from the recorded one means the wiki
 * changed after the scan, and the summary is served with `stale: true`
 * ("checked before the wiki last changed"), never as a current count. The
 * limit, stated: an edit made OUTSIDE the app (Obsidian) that does not touch
 * log.md is not seen until the next scan. A full page-signature check would
 * see it, at ~30 ms per 3,000-page domain on a POLLED endpoint; the log mark
 * costs one stat per domain.
 *
 * Nothing here ever writes stdout.
 */
import { readFile, stat, mkdir } from 'fs/promises';
import path from 'path';
import { getHealthSummaryPath } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';
import { wikiPath } from './files.js';
// The Health page's own row rules, so a domain's ◆ is the same count on every
// screen. The model is DOM-free and import-free (src/public/next/views/domain/
// health-model.js); setup-check.js reads shared/ the same way.
import { choiceRows, freeRows } from '../public/next/views/domain/health-model.js';

/**
 * The choices and free repairs, by the Health page's rules. REAUDIT minor 4
 * (v4.11.1): `remembered` — the domain's remembered OPEN duplicate pairs
 * (health-ai.js semanticRememberedPairs over duplicate-checks.js: answers that
 * still apply, pages still there, not dismissed) — enter `choices` exactly as
 * the open domain's page adds them (domains.js healthChoiceInputs): every pair
 * to "Two pages may be the same", and a high-confidence spelling variant also
 * to "Spelling variants" (never on a read-only mirror). So Home, the rail, the
 * sidebar and the domain header give ONE number.
 */
export function countChoicesAndFree(report, o = {}) {
  try {
    const pairs = Array.isArray(o.remembered) ? o.remembered.filter((p) => p && typeof p === 'object') : [];
    const batch = o.readonly ? [] : pairs.filter((p) => p.confidence === 'high' && p.spellingVariant === true);
    return { choices: choiceRows(report || {}, { pairs, batch }).length, free: freeRows(report || {}).length };
  } catch {
    return { choices: null, free: null };
  }
}

/** The eight categories the Domains view sums (views/domains.js HEALTH_CATEGORIES); v3.83.0 added indexDrift (0 or 1), v3.84.0 summaryLinkSections. */
export const HEALTH_ISSUE_KEYS = Object.freeze([
  'brokenLinks', 'orphans', 'crossFolderDupes', 'hyphenVariants', 'folderPrefixLinks', 'missingBacklinks',
  'indexDrift',
  // v3.84.0 — one row per summary whose two link lists need tidying (auto-fixable).
  'summaryLinkSections',
]);

export function countOpenIssues(report) {
  if (!report || typeof report !== 'object') return 0;
  let n = 0;
  for (const k of HEALTH_ISSUE_KEYS) n += Array.isArray(report[k]) ? report[k].length : 0;
  return n;
}

/** log.md's identity as a string, or null when there is no log. */
export async function wikiLogMark(domain) {
  try {
    const st = await stat(path.join(wikiPath(domain), 'log.md'), { bigint: true });
    return `${st.mtimeNs}:${st.size}`;
  } catch {
    return null;
  }
}

async function readAll() {
  try {
    const parsed = JSON.parse(await readFile(getHealthSummaryPath(), 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

// One writer at a time in this process: a read-modify-write per call, chained,
// so two scans finishing together cannot drop each other's entry.
let chain = Promise.resolve();
function mutate(fn) {
  const run = chain.then(async () => {
    const all = await readAll();
    const changed = fn(all);
    if (!changed) return;
    const file = getHealthSummaryPath();
    await mkdir(path.dirname(file), { recursive: true });
    await writeFileAtomic(file, JSON.stringify(all, null, 2) + '\n');
  });
  chain = run.catch(() => {});
  return run;
}

const SAFE_SLUG = /^[a-z0-9][a-z0-9._-]{0,127}$/i;

/**
 * Record a finished scan. Never throws — a cache must not fail a scan.
 * `o.remembered` / `o.readonly`: see countChoicesAndFree (REAUDIT minor 4).
 */
export async function recordHealthSummary(domain, report, o = {}) {
  if (typeof domain !== 'string' || !SAFE_SLUG.test(domain) || !report) return { recorded: false, reason: 'invalid' };
  const scannedAt = typeof report.scannedAt === 'string' && Number.isFinite(Date.parse(report.scannedAt))
    ? report.scannedAt : new Date().toISOString();
  // v4.12.0 (C-7, CONTRACT §0.8): the mark is taken BEFORE the scan by the
  // caller (scanAndRecord) and passed in; a mark that moved while the scan ran
  // (an ingest wrote log.md meanwhile) is a reading of an older wiki — it is
  // NOT recorded (the next scan tries again). A caller with no mark (none
  // left in the app) keeps the old order.
  const hasMark = Object.prototype.hasOwnProperty.call(o, 'logMark');
  const now = await wikiLogMark(domain);
  if (hasMark && (o.logMark ?? null) !== (now ?? null)) return { recorded: false, reason: 'mark-moved' };
  const logMark = hasMark ? (o.logMark ?? null) : now;
  try {
    await mutate((all) => {
      const prev = all[domain];
      // An older report (a scan cache hit carries its original scannedAt) never
      // overwrites a newer one.
      if (prev && Date.parse(prev.scannedAt) > Date.parse(scannedAt)) return false;
      const { choices, free } = countChoicesAndFree(report, o);
      all[domain] = { count: countOpenIssues(report), choices, free, scannedAt, logMark };
      return true;
    });
    return { recorded: true, reason: null };
  } catch (err) {
    process.stderr.write(`[health-summary] could not record ${domain}: ${err && err.message}\n`);
    return { recorded: false, reason: 'error' };
  }
}

let _scanFn = null;
/** TEST-ONLY: replace the scan (domain, opts) → report, or null to restore. */
export function __setScanForTest(fn) { _scanFn = typeof fn === 'function' ? fn : null; }

/**
 * v4.12.0 (C-7): the ONE scan-and-keep path, used by GET /api/health/:domain
 * and the background scheduler. The log mark is taken BEFORE the scan; the
 * record is refused when it moved. Read-only on the wiki; writes only the kept
 * summary. No provider call (remembered duplicate pairs are read from disk).
 *
 * @returns {Promise<{ report, recorded: boolean, reason: string|null }>}
 */
const _routeScans = new Map();   // domain → count of scan-route requests in flight
/** Is a Health scan route request reading this domain now? (the background gate) */
export function isScanInFlight(domain) { return (_routeScans.get(domain) || 0) > 0; }

export async function scanAndRecord(domain, { source = 'route', noCache = false } = {}) {
  if (source !== 'route') return scanAndRecordNow(domain, { source, noCache });
  _routeScans.set(domain, (_routeScans.get(domain) || 0) + 1);
  try { return await scanAndRecordNow(domain, { source, noCache }); }
  finally {
    const n = (_routeScans.get(domain) || 1) - 1;
    if (n > 0) _routeScans.set(domain, n); else _routeScans.delete(domain);
  }
}

async function scanAndRecordNow(domain, { source, noCache }) {
  const logMark = await wikiLogMark(domain);
  const { scanWiki, collapseRepeatedLinks } = await import('./health.js');
  const raw = _scanFn ? await _scanFn(domain, { noCache, source }) : await scanWiki(domain, noCache ? { noCache: true } : {});
  const report = collapseRepeatedLinks(raw);
  let remembered = [];
  try {
    const { semanticRememberedPairs } = await import('./health-ai.js');
    remembered = (await semanticRememberedPairs(domain)).pairs || [];
  } catch { remembered = []; }
  let readonly = false;
  try {
    const { isDomainReadonly } = await import('./files.js');
    readonly = await isDomainReadonly(domain);
  } catch { readonly = false; }
  const rec = await recordHealthSummary(domain, report, { remembered, readonly, logMark });
  return { report, recorded: !!(rec && rec.recorded), reason: rec ? rec.reason : null };
}

/**
 * The served summary for each of `domains`: `{count, choices, free, scannedAt,
 * stale}`, or absent (never scanned on this machine). `choices` and `free` are
 * null for an entry recorded before they were kept — except a legacy entry
 * with `count === 0`, served as 0 and 0 (reaudit N1).
 */
export async function readHealthSummaries(domains) {
  const all = await readAll();
  const out = {};
  await Promise.all((domains || []).map(async (d) => {
    const e = all[d];
    if (!e || !Number.isInteger(e.count) || e.count < 0 || typeof e.scannedAt !== 'string') return;
    const mark = await wikiLogMark(d);
    const whole = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
    // Reaudit N1: an entry kept before `choices` was recorded whose issue
    // count is 0 is CERTAINLY 0 choices and 0 free repairs (both are subsets
    // of its issues); one with issues stays null ("checked before this
    // update"), never guessed.
    const legacyZero = e.count === 0 && e.choices === undefined && e.free === undefined;
    out[d] = { count: e.count, choices: legacyZero ? 0 : whole(e.choices), free: legacyZero ? 0 : whole(e.free), scannedAt: e.scannedAt, stale: mark !== (e.logMark ?? null) };
  }));
  return out;
}

/** A deleted domain's summary goes with it (a new domain of that name starts unscanned). */
export function forgetHealthSummary(domain) {
  return mutate((all) => {
    if (!Object.prototype.hasOwnProperty.call(all, domain)) return false;
    delete all[domain];
    return true;
  }).catch(() => {});
}

/** A renamed domain keeps its summary under the new slug. */
export function renameHealthSummary(oldSlug, newSlug) {
  if (oldSlug === newSlug) return Promise.resolve();
  return mutate((all) => {
    if (!Object.prototype.hasOwnProperty.call(all, oldSlug)) return false;
    all[newSlug] = all[oldSlug];
    delete all[oldSlug];
    return true;
  }).catch(() => {});
}

export const __testing = { readAll };
