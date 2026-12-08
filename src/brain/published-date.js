/**
 * src/brain/published-date.js — a source's OWN publication date (F4, 2026-12-07).
 *
 * WHY. Ask's "the last 5 articles" orders summaries by `pageDate`
 * (chat-recency.js): `published:` first, else the day the page was added. A
 * page carried only the day it was ADDED, so an old article compiled last week
 * looked newest. This module finds the date a source STATES it was published
 * or written — never a guess, never the ingest day, never a model's reading.
 *
 * DETERMINISTIC ONLY. No model is asked: the ingest prompt is unchanged (its
 * stable batch prefix stays byte-identical, so caching is untouched), and the
 * same text always gives the same answer.
 *
 *   statedDateInSource(text, {today})   → ingest: the source's own words.
 *       1. an .md source's YAML frontmatter (published, date, pubDate, …);
 *       2. a LABELLED line near the top ("Published: …", "Date: …",
 *          "Written on …", "Posted …"), outside code fences and quotes;
 *       3. a byline near the top ("May 14, 2026 · 5 min read", or a line that
 *          is only a full date).
 *     The first tier that has a date decides; within a tier every date found
 *     must agree, or there is none (ambiguous).
 *   statedDateInSummary(body, {today})  → Health's fill: a LABELLED line
 *       anywhere in a summary's own text ("- Published: April 23, 2026, by …",
 *       "- Written on the fourth of May, 2026."). Never "Date:" (a summary's
 *       "Date:" is as often an event's), never a date inside a sentence.
 *
 * WHAT COUNTS AS A DATE. ISO `2026-11-15`; `15 November 2026`, `November 15,
 * 2026`, `Nov. 15th 2026`, `the fourth of May, 2026`; a month alone
 * (`November 2026`, `2026-11`) is recorded as `YYYY-MM` — the precision the
 * source gave, never padded to a day. A year alone is too coarse: none.
 * Numeric forms other than ISO (`03/04/2026`, `4.5.2026`) are AMBIGUOUS (day or
 * month first?) and never read. A date after today, before 1900, or a "Date:"
 * equal to today (an export stamp, not a publication) is refused.
 *
 * PURE: no file, no network, never writes stdout (reachable from mcp/ through
 * ingest.js and files.js).
 */

const MONTHS = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4,
  may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, october: 10, oct: 10, november: 11, nov: 11,
  december: 12, dec: 12,
};
const ORDINAL_WORDS = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8,
  ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14,
  fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19,
  twentieth: 20, 'twenty-first': 21, 'twenty-second': 22, 'twenty-third': 23,
  'twenty-fourth': 24, 'twenty-fifth': 25, 'twenty-sixth': 26, 'twenty-seventh': 27,
  'twenty-eighth': 28, 'twenty-ninth': 29, thirtieth: 30, 'thirty-first': 31,
};
const MON = '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\\.?';
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
const ORD = `(${Object.keys(ORDINAL_WORDS).sort((a, b) => b.length - a.length).join('|')})`;
const YEAR = '(\\d{4})';
// The date must END here: end of text, or a separator, never more digits.
const END = '(?=$|[\\s,;.)·•|—–(*_\\]])';

// Each form: [regex anchored at the start of the remaining text, builder].
const FORMS = [
  [new RegExp(`^(\\d{4})-(\\d{2})-(\\d{2})(?:[T ][0-9:.]+(?:Z|[+-]\\d{2}:?\\d{2})?)?${END}`), (m) => ({ y: +m[1], mo: +m[2], d: +m[3] })],
  [new RegExp(`^(\\d{4})-(\\d{2})${END}`), (m) => ({ y: +m[1], mo: +m[2] })],
  [new RegExp(`^(?:the\\s+)?${DAY}\\s+(?:of\\s+)?${MON},?\\s+${YEAR}${END}`, 'i'), (m) => ({ y: +m[3], mo: MONTHS[m[2].toLowerCase()], d: +m[1] })],
  [new RegExp(`^(?:the\\s+)?${ORD}\\s+(?:of\\s+)?${MON},?\\s+${YEAR}${END}`, 'i'), (m) => ({ y: +m[3], mo: MONTHS[m[2].toLowerCase()], d: ORDINAL_WORDS[m[1].toLowerCase()] })],
  [new RegExp(`^${MON}\\s+${DAY},?\\s+${YEAR}${END}`, 'i'), (m) => ({ y: +m[3], mo: MONTHS[m[1].toLowerCase()], d: +m[2] })],
  [new RegExp(`^${MON},?\\s+${YEAR}${END}`, 'i'), (m) => ({ y: +m[2], mo: MONTHS[m[1].toLowerCase()] })],
];
// Numeric day/month forms other than ISO: ambiguous, never read.
const AMBIGUOUS_NUMERIC = /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}(?=$|[^\d])/;

const p2 = (n) => String(n).padStart(2, '0');

function isRealDay(y, mo, d) {
  if (mo < 1 || mo > 12 || d < 1) return false;
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return d <= last;
}

/**
 * Read a date at the very start of `s`. Returns
 *   { date: 'YYYY-MM-DD' | 'YYYY-MM', text } — the date and the words it came from;
 *   { ambiguous: true, text }                — a numeric non-ISO date;
 *   null                                      — no date here.
 * Not validated against today (see validStatedDate).
 */
export function readDateAt(s) {
  if (typeof s !== 'string') return null;
  const t = s.replace(/^\s+/, '');
  if (AMBIGUOUS_NUMERIC.test(t)) return { ambiguous: true, text: t.match(AMBIGUOUS_NUMERIC)[0] };
  for (const [re, build] of FORMS) {
    const m = t.match(re);
    if (!m) continue;
    const v = build(m);
    if (!v.mo || v.mo < 1 || v.mo > 12) return null;
    if (v.d !== undefined) {
      if (!isRealDay(v.y, v.mo, v.d)) return null;
      return { date: `${v.y}-${p2(v.mo)}-${p2(v.d)}`, text: m[0] };
    }
    return { date: `${v.y}-${p2(v.mo)}`, text: m[0] };
  }
  return null;
}

/**
 * Is a read date plausible as a publication date? Not after `today` (at its
 * own precision), not before 1900, and — when `notToday` — not today itself.
 */
export function validStatedDate(date, today, { notToday = false } = {}) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}(-\d{2})?$/.test(date)) return false;
  if (typeof today !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return false;
  const y = +date.slice(0, 4);
  if (y < 1900) return false;
  if (date > today.slice(0, date.length)) return false;
  if (notToday && date === today) return false;
  return true;
}

/**
 * Every date found must agree. One that only adds precision to another
 * ("2026-04" and "2026-04-23") agrees; the precise one is kept.
 * Returns the agreed candidate, or null (none, or a disagreement).
 */
function agree(cands) {
  if (!cands.length) return null;
  let best = cands[0];
  for (const c of cands.slice(1)) {
    if (c.date === best.date) continue;
    if (c.date.startsWith(best.date + '-')) { best = c; continue; }
    if (best.date.startsWith(c.date + '-')) continue;
    return null;
  }
  return best;
}

// ── Labels ───────────────────────────────────────────────────────────────
// "Published:", "Published on", "**Published:**", "Date published:",
// "Originally published", "Written on", "Posted", "Dated" … followed directly
// by the date. `date` only in the SOURCE head (see GENERIC_DATE_LABEL).
const PUB_LABEL = '(?:originally\\s+)?(?:first\\s+)?(?:published|publication\\s+date|date\\s+published|date\\s+of\\s+publication|written|date\\s+written|posted|dated)';
const GENERIC_DATE_LABEL = '(?:date)';
const LABEL_TAIL = '(?:\\s*\\*{0,2}\\s*(?::|-|–|—)\\s*\\*{0,2}|\\s+(?:on|in)\\b|\\s*\\*{0,2}\\s*:?)\\s*';

function labelRegex(labels) {
  // optional bullet, optional bold/italic, the label, its punctuation, then the rest
  return new RegExp(`^(?:[-*+]\\s+)?(?:\\*{1,2}|_{1,2})?(${labels})(?:\\*{1,2}|_{1,2})?${LABEL_TAIL}(.*)$`, 'i');
}
const RE_PUB_LINE = labelRegex(PUB_LABEL);
const RE_DATE_LINE = labelRegex(GENERIC_DATE_LABEL);

/** Lines outside code fences and block quotes, with their original text. */
function plainLines(text) {
  const out = [];
  let fence = null;
  for (const raw of String(text).split('\n')) {
    const line = raw.replace(/\r$/, '');
    const f = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      continue;
    }
    if (fence) continue;
    if (/^\s{0,3}>/.test(line)) continue;            // a quote is someone else's words
    out.push(line);
  }
  return out;
}

/** A labelled line → candidate {date, text, line} | {ambiguous} | null. */
function labelled(line, re, today, opts) {
  const m = line.trim().match(re);
  if (!m) return null;
  const r = readDateAt(m[2]);
  if (!r) return null;
  if (r.ambiguous) return { ambiguous: true, line: line.trim() };
  if (!validStatedDate(r.date, today, opts)) return { invalid: true, line: line.trim() };
  return { date: r.date, text: line.trim() };
}

const FM_KEYS = new Set([
  'published', 'publish_date', 'publishdate', 'published_at', 'publishedat', 'published_on',
  'publication_date', 'publicationdate', 'date_published', 'datepublished', 'pubdate', 'pub_date',
  'date', 'written', 'date_written',
]);

/**
 * The date a SOURCE states it was published or written, or null.
 * Returns { date, text, how: 'frontmatter'|'label'|'byline' } or null.
 */
export function statedDateInSource(text, { today } = {}) {
  if (typeof text !== 'string' || !text.trim()) return null;
  let rest = text.replace(/^﻿/, '');
  // 1. YAML frontmatter of a markdown source.
  const fm = rest.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (fm) {
    rest = rest.slice(fm[0].length);
    const cands = [];
    let ambiguous = false;
    for (const l of fm[1].split(/\r?\n/)) {
      const m = l.match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/);
      if (!m || !FM_KEYS.has(m[1].toLowerCase())) continue;
      const v = m[2].trim().replace(/^["']|["']$/g, '');
      const r = readDateAt(v);
      if (!r) continue;
      if (r.ambiguous) { ambiguous = true; continue; }
      // the value must be ONLY the date (a time on an ISO date is fine)
      if (v.slice(r.text.length).trim() !== '') continue;
      const generic = m[1].toLowerCase() === 'date';
      if (!validStatedDate(r.date, today, { notToday: generic })) continue;
      cands.push({ date: r.date, text: l.trim() });
    }
    if (ambiguous && !cands.length) return null;
    if (cands.length) { const a = agree(cands); return a ? { ...a, how: 'frontmatter' } : null; }
  }
  // The head of the text: the first 40 non-empty plain lines, at most 6,000 chars.
  const head = [];
  let chars = 0;
  for (const l of plainLines(rest)) {
    if (!l.trim()) continue;
    head.push(l);
    chars += l.length + 1;
    if (head.length >= 40 || chars >= 6000) break;
  }
  // 2. Labelled lines.
  const lab = [];
  let labAmbiguous = false;
  for (const l of head) {
    const c = labelled(l, RE_PUB_LINE, today, {}) || labelled(l, RE_DATE_LINE, today, { notToday: true });
    if (!c) continue;
    if (c.ambiguous) { labAmbiguous = true; continue; }
    if (c.invalid) continue;
    lab.push(c);
  }
  if (lab.length) { const a = agree(lab); return a && !labAmbiguous ? { ...a, how: 'label' } : null; }
  if (labAmbiguous) return null;
  // 3. A byline in the first 12 lines: "May 14, 2026 · 5 min read", or a line
  //    that is ONLY a full date (a day, never a month alone).
  const by = [];
  for (const l of head.slice(0, 12)) {
    const s = l.trim().replace(/^[*_]+|[*_]+$/g, '').trim();
    const parts = s.split(/\s+[·•|—–]\s+/);
    const isReadTime = (p) => /^\d+\s*min(?:ute)?s?\s+read$/i.test(p.trim());
    let dateParts = parts;
    if (parts.length > 1) {
      if (!parts.some(isReadTime)) continue;
      dateParts = parts.filter((p) => !isReadTime(p));
    }
    for (const p of dateParts) {
      const r = readDateAt(p);
      if (!r || r.ambiguous || r.text.trim() !== p.trim()) continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
      if (!validStatedDate(r.date, today, { notToday: true })) continue;
      by.push({ date: r.date, text: l.trim() });
    }
  }
  if (by.length) { const a = agree(by); return a ? { ...a, how: 'byline' } : null; }
  return null;
}

/**
 * A labelled line that may be about ANOTHER work or edition ("Originally
 * published March 1962; this review is from 2026", "First published 1998, this
 * reprint 2026"): it says "originally"/"first published", mentions a review,
 * reprint, reissue, edition or translation, or names a year other than the
 * date's own. Such a line is ambiguous, never a date to write (F4 B, N5).
 */
function describesAnotherWork(c) {
  const line = c.text;
  if (/\b(?:originally|first)\s+published\b/i.test(line)) return true;
  if (/\b(?:review|reviews|reviewed|reprint|reprinted|republish(?:ed)?|reissue[d]?|re-?release[d]?|edition|translation|translated)\b/i.test(line)) return true;
  const own = c.date.slice(0, 4);
  const years = line.match(/(?<![\d-])(?:1[5-9]\d\d|20\d\d)(?![\d])/g) || [];
  return years.some((y) => y !== own);
}

/**
 * The date a SUMMARY's own text states its source was published or written:
 * a LABELLED line anywhere in the body (outside code and quotes).
 * Returns { date, text } | { ambiguous: true, lines } | null.
 */
export function statedDateInSummary(body, { today } = {}) {
  if (typeof body !== 'string' || !body.trim()) return null;
  const cands = [];
  const odd = [];
  for (const l of plainLines(body)) {
    const c = labelled(l, RE_PUB_LINE, today, {});
    if (!c) continue;
    if (c.ambiguous || c.invalid) { odd.push(c.line); continue; }
    if (describesAnotherWork(c)) { odd.push(c.text); continue; }
    cands.push(c);
  }
  if (!cands.length) return odd.length ? { ambiguous: true, lines: odd } : null;
  const a = agree(cands);
  if (!a || odd.length) return { ambiguous: true, lines: [...cands.map((c) => c.text), ...odd] };
  return { date: a.date, text: a.text };
}

/** `published:` as a frontmatter value pageDate reads: a day or a month. */
export const PUBLISHED_VALUE_RE = /^\d{4}-\d{2}(?:-\d{2})?$/;
