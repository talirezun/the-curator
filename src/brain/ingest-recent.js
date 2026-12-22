/**
 * src/brain/ingest-recent.js — "Added recently": what reached this domain, newest
 * first, for the Add tab's list (the "Your brain" redesign, B-9, 2026-12-02).
 *
 * READ-ONLY. It writes nothing, takes no lock and calls no model. Three sources,
 * each already on this computer, and nothing is invented to fill a gap:
 *
 *   1. The domain's `wiki/log.md` — every ingest appends one entry
 *      (`## [YYYY-MM-DD] ingest | <title>`, then "Pages created or updated:" and,
 *      when there were any, "Warnings:"). It is synced, so it also carries runs
 *      from another computer. It says the DAY, the title, the pages written and
 *      the notes; it does NOT say which pages were new and which were updated.
 *   2. The batch queue's jobs on this computer (src/brain/ingest-queue.js): per
 *      file, the created / updated / unchanged counts and the exact finish time.
 *   3. The single-file activity record (src/brain/ingest-activity.js, in memory,
 *      30 minutes): the full report of the last single-file run per domain —
 *      every change, every note and what it spent.
 *
 * A log entry is the row; 2 and 3 only ENRICH a row they match (same title, same
 * local day), each consumed once. Where only the log knows a run, the row says
 * "pages written" and the report says that the split and the spend were not kept
 * on this computer — an honest gap, never a guessed split.
 *
 * NEVER THROWS for a missing or unreadable log: an empty list is "nothing added
 * yet", which the screen says in words.
 */

import { readFile, readdir, stat, open } from 'fs/promises';
import path from 'path';
import { wikiPath } from './files.js';
import { localDateStamp } from './local-date.js';
import { leftByThisSource, unwrittenPages } from './ingest.js';
import { estimateIngestQueueCost } from './ingest-queue.js';
import { hashRawSource, readManifest, resolveRawSource } from './raw-store.js';
import { sourcesPath } from './source-text.js';

/** How much of the end of log.md is read. The newest entries are at the end. */
export const LOG_TAIL_BYTES = 512 * 1024;
/** Rows returned at most. */
export const RECENT_MAX = 10;
const MAX_PAGES = 300;
const MAX_NOTES = 60;
const MAX_TEXT = 2000;

const HEAD_RE = /^## \[(\d{4}-\d{2}-\d{2})\] ingest \| (.*)$/;

const clip = (s, n = MAX_TEXT) => {
  const t = String(s == null ? '' : s);
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
};

/**
 * Parse ingest entries out of log.md text. Pure. Oldest first, as written.
 * Lines of other entry kinds (repair, compile, Shared Brain pull) are skipped.
 * @returns {{date:string,title:string,pages:string[],notes:string[]}[]}
 */
export function parseIngestLog(text) {
  const out = [];
  if (typeof text !== 'string' || !text) return out;
  let cur = null;
  let section = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (line.startsWith('## [')) {
      if (cur) out.push(cur);
      const m = HEAD_RE.exec(line);
      cur = m ? { date: m[1], title: m[2].trim(), pages: [], notes: [] } : null;
      section = null;
      continue;
    }
    if (!cur) continue;
    if (/^Pages created or updated:\s*$/.test(line)) { section = 'pages'; continue; }
    if (/^Warnings:\s*$/.test(line)) { section = 'notes'; continue; }
    const item = /^\s+- (.*)$/.exec(line);
    if (item && section === 'pages') { if (cur.pages.length < MAX_PAGES) cur.pages.push(clip(item[1].trim(), 512)); continue; }
    if (item && section === 'notes') { if (cur.notes.length < MAX_NOTES) cur.notes.push(clip(item[1].trim())); continue; }
  }
  if (cur) out.push(cur);
  return out.filter((e) => e.title);
}

/** The end of a file, at most `max` bytes, cut to the first whole line. */
async function readTail(file, max) {
  const st = await stat(file);
  if (st.size <= max) return readFile(file, 'utf8');
  const fh = await open(file, 'r');
  try {
    const buf = Buffer.alloc(max);
    await fh.read(buf, 0, max, st.size - max);
    const s = buf.toString('utf8');
    const nl = s.indexOf('\n');
    return nl === -1 ? '' : s.slice(nl + 1);
  } finally {
    await fh.close();
  }
}

function localDayOf(value) {
  const d = typeof value === 'number' ? new Date(value) : new Date(String(value || ''));
  return Number.isFinite(d.getTime()) ? localDateStamp(d) : null;
}

function countsOf(changes) {
  const c = { created: 0, updated: 0, unchanged: 0 };
  for (const x of Array.isArray(changes) ? changes : []) {
    if (x && Object.prototype.hasOwnProperty.call(c, x.status)) c[x.status]++;
  }
  return c;
}

/**
 * Compose the rows. Pure over its inputs, so a suite drives it without a disk.
 * @param {ReturnType<typeof parseIngestLog>} entries  oldest first
 * @param {object[]} activity  wire activity records (any domain; filtered here)
 * @param {object[]} jobs      wire batch jobs (any domain; filtered here)
 * @param {string} domain
 */
export function composeRecent(entries, activity, jobs, domain, limit = RECENT_MAX) {
  const rows = [];
  const list = Array.isArray(entries) ? entries.slice().reverse() : [];

  // Enrichment candidates, newest first, each usable once.
  const singles = (Array.isArray(activity) ? activity : [])
    .filter((a) => a && a.domain === domain && a.status === 'done' && a.result && a.result.title)
    .map((a) => ({ kind: 'single', title: a.result.title, day: localDayOf(a.finishedAt), at: a.finishedAt, rec: a }));
  const batchItems = [];
  for (const j of Array.isArray(jobs) ? jobs : []) {
    if (!j || j.domain !== domain || !Array.isArray(j.items)) continue;
    const done = j.items.filter((it) => it && it.status === 'done' && it.result && it.result.title);
    for (const it of done) {
      batchItems.push({ kind: 'batch', title: it.result.title, day: localDayOf(it.finishedAt), at: Date.parse(it.finishedAt) || 0, item: it, job: j, files: j.items.length });
    }
  }
  const pool = singles.concat(batchItems).sort((a, b) => (b.at || 0) - (a.at || 0));
  const used = new Set();

  for (const e of list) {
    if (rows.length >= limit) break;
    const hit = pool.find((p) => !used.has(p) && p.title === e.title && p.day === e.date);
    if (hit) used.add(hit);
    const row = {
      id: 'r' + rows.length + '-' + e.date,
      title: clip(e.title, 512),
      date: e.date,
      finishedAt: null,
      source: null,
      pagesWritten: e.pages.length,
      pages: e.pages,
      created: null,
      updated: null,
      unchanged: null,
      changes: null,
      notes: e.notes,
      notesTotal: e.notes.length,
      spent: null,
      tokenUsage: null,
      ranIn: null,
      batch: null,
      fullReport: false,
    };
    if (hit && hit.kind === 'single') {
      const r = hit.rec.result;
      const changes = Array.isArray(r.changes) ? r.changes : [];
      const c = countsOf(changes);
      row.finishedAt = Number.isFinite(hit.rec.finishedAt) ? new Date(hit.rec.finishedAt).toISOString() : null;
      row.source = hit.rec.filename || null;
      row.created = c.created; row.updated = c.updated; row.unchanged = c.unchanged;
      row.changes = changes.slice(0, MAX_PAGES).map((x) => ({ canonPath: clip(x.canonPath, 512), status: x.status }));
      if (Array.isArray(r.warnings) && r.warnings.length) { row.notes = r.warnings.slice(0, MAX_NOTES).map((w) => clip(w)); }
      row.notesTotal = Number.isFinite(r.warningsTotal) ? r.warningsTotal : row.notes.length;
      row.spent = r.spent || null;
      row.tokenUsage = r.tokenUsage || null;
      row.ranIn = 'single';
      row.fullReport = true;
    } else if (hit && hit.kind === 'batch') {
      const it = hit.item;
      const cc = it.result.changeCounts || {};
      row.finishedAt = it.finishedAt || null;
      row.source = it.name || null;
      row.created = Number.isFinite(cc.created) ? cc.created : null;
      row.updated = Number.isFinite(cc.updated) ? cc.updated : null;
      row.unchanged = Number.isFinite(cc.unchanged) ? cc.unchanged : null;
      if (Number.isFinite(it.result.warningCount) && it.result.warningCount > row.notesTotal) row.notesTotal = it.result.warningCount;
      row.tokenUsage = it.tokenUsage || null;
      row.ranIn = 'batch';
      row.batch = {
        files: hit.files,
        spentUsd: Number.isFinite(hit.job.spentUsd) ? hit.job.spentUsd : null,
        spendIsEstimated: hit.job.spendIsEstimated === true,
        spendUnknown: hit.job.spendUnknown === true,
        ranOn: it.ranOn || null,
      };
    }
    rows.push(row);
  }
  return rows;
}

/**
 * The pages a source was to write and that the AI did not write, with the price of asking
 * for those pages only. null when there is none. The number comes from the pages on disk
 * now, so it goes down as they are written, by whatever way.
 *
 * `filename` is null when the original is not on this computer (raw/ is not backed up), or
 * when the copy here is not what the run that left the pages read (`otherVersion`). `lastTry` says how the
 * last press went: { written, stopped }.
 * @returns {Promise<{summaryPath:string, pages:string[], source:string|null, filename:string|null,
 *   otherVersion:boolean, lastTry:object|null, priced:object|null}|null>}  `priced` is the batch estimate's own answer
 */
export async function unwrittenOffer(domain, summaryPath) {
  const pages = await unwrittenPages(domain, summaryPath);
  if (!pages.length) return null;
  const out = { summaryPath, pages: pages.map((p) => p.path).slice(0, MAX_PAGES), count: pages.length, source: null, filename: null, otherVersion: false, lastTry: null, priced: null };
  const records = await readManifest(domain);
  const last = records.filter((r) => r.summaryPath === summaryPath && r.completed !== false && !r.keptText).pop();
  out.source = last ? last.filename : null;
  out.lastTry = last && last.fill ? last.fill : null;
  const raw = last ? await resolveRawSource(domain, last.filename) : null;
  if (!raw || !raw.ok) return out;
  if (!leftByThisSource(records, summaryPath, await hashRawSource(raw.absPath))) return { ...out, otherVersion: true };
  out.filename = raw.filename;
  out.priced = await estimateIngestQueueCost(domain, [{ name: raw.filename, size: await textSize(domain, summaryPath, raw.bytes) }], { onlyUnwritten: pages.length });
  return out;
}

/** What the price is worked out from: the source's kept text when there is one (a PDF is far larger than its text). */
async function textSize(domain, summaryPath, fallback) {
  const stem = `${path.posix.basename(summaryPath, '.md')}.`;
  try {
    const kept = (await readdir(sourcesPath(domain))).filter((n) => n.startsWith(stem) && /^[0-9a-f]{8}\.txt$/.test(n.slice(stem.length)));
    if (kept.length === 1) return (await stat(path.join(sourcesPath(domain), kept[0]))).size;
  } catch { /* none kept */ }
  return fallback;
}

/**
 * The rows for one domain. Reads log.md's tail; the activity records and the
 * batch jobs are passed in by the route (already wire-safe there).
 */
export async function recentIngests(domain, { activity = [], jobs = [], limit = RECENT_MAX } = {}) {
  let text = '';
  try {
    text = await readTail(path.join(wikiPath(domain), 'log.md'), LOG_TAIL_BYTES);
  } catch {
    text = '';
  }
  const all = composeRecent(parseIngestLog(text), activity, jobs, domain, Infinity);
  const rows = all.slice(0, limit);
  // Only a run that said so can have left pages unwritten, so an ordinary list reads no page.
  // The newest run that names the summary carries it, and stays listed until it is settled,
  // however much was added since.
  const seen = new Set();
  for (const row of all) {
    const summaryPath = row.pages.find((p) => p.startsWith('summaries/'));
    if (!summaryPath || seen.has(summaryPath) || seen.size >= RECENT_MAX || !row.notes.some((n) => /\bstub\b/i.test(n))) continue;
    seen.add(summaryPath);
    try {
      const offer = await unwrittenOffer(domain, summaryPath);
      if (offer) { row.unwritten = offer; if (!rows.includes(row)) rows.push(row); }
    } catch (err) { console.error('[ingest-recent] unwritten pages:', err && err.message); }
  }
  return rows;
}
