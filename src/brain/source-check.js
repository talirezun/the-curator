/**
 * What an agent's pages left out (v4.22.0).
 *
 * Two doors lead into a brain. The app reads the source itself and warns when text is
 * lost; `compile_to_wiki` sees only the pages an agent composed, so a figure the agent
 * passed over was gone and nobody could say so. With `source_text` the server compares
 * the text with the pages, by code: no AI, no cost, and never a refusal.
 *
 * What counts as a detail, and when a page holds it in another written form, is the
 * look-up's answer (detail-lookup.js), so this check and a later question agree.
 * Names are left out: a capitalised word is too often no name.
 *
 * Pure. Reachable from mcp/: never writes to stdout.
 */
import { extractDetails, detailsMissingFrom } from '../public/next/shared/detail-lookup.js';

/** Longer texts are checked up to here, and the reply says so. */
export const SOURCE_CHECK_MAX_CHARS = 400_000;
const MAX_LINES = 25;
const MAX_LINE_CHARS = 200;

const PAGE_NUMBER_LINE = /^\W*(?:page|p\.|stran|seite)?\s*\d{1,4}\s*(?:(?:of|od|von|\/)\s*\d{1,4})?\W*$/i;

/** A page number, a list or heading number, one bare digit: not what anyone looks up. */
function isTrivia(d, text) {
  if (PAGE_NUMBER_LINE.test(d.line)) return true;
  if (d.kind !== 'figure') return false;
  if (/^\d$/.test(d.raw)) return true;
  const start = d.index - (text.lastIndexOf('\n', d.index - 1) + 1);
  return /^[\s#>*-]*$/.test(d.line.slice(0, start)) && /^\d{1,3}(?:\.\d{1,3})*$/.test(d.raw) && /^[.)]?\s/.test(d.line.slice(start + d.raw.length))
    && (/^[.)]/.test(d.line.slice(start + d.raw.length)) || /^\s*#/.test(d.line));
}

function clip(line, at) {
  const s = line.trim();
  if (s.length <= MAX_LINE_CHARS) return s;
  const from = Math.max(0, Math.min(at - 60, s.length - MAX_LINE_CHARS));
  return `${from ? '…' : ''}${s.slice(from, from + MAX_LINE_CHARS).trim()}${from + MAX_LINE_CHARS < s.length ? '…' : ''}`;
}

/**
 * @param {string} sourceText  what the pages were made from, word for word
 * @param {string[]} pages     the text of every page of the call
 * @returns {{ details: number, on_pages: number, missing: number,
 *   missing_lines: Array<{ line: string, details: string[] }>, more_lines?: number, note?: string }}
 */
export function checkAgainstSource(sourceText, pages) {
  const text = sourceText.slice(0, SOURCE_CHECK_MAX_CHARS);
  const wanted = (d) => d.kind !== 'name' && !isTrivia(d, text);
  const all = new Set(extractDetails(text).filter(wanted).map((d) => `${d.kind}:${d.keys.join('|')}`));
  const missing = detailsMissingFrom(text, pages).filter(wanted);
  const lines = new Map();
  for (const d of missing) {
    const start = text.lastIndexOf('\n', d.index - 1) + 1;
    if (!lines.has(start)) lines.set(start, { line: clip(d.line, d.index - start), details: [] });
    lines.get(start).details.push(d.raw);
  }
  const list = [...lines.values()];
  return {
    details: all.size,
    on_pages: all.size - missing.length,
    missing: missing.length,
    missing_lines: list.slice(0, MAX_LINES),
    ...(list.length > MAX_LINES ? { more_lines: list.length - MAX_LINES } : {}),
    ...(sourceText.length > SOURCE_CHECK_MAX_CHARS ? { note: `Only the first ${SOURCE_CHECK_MAX_CHARS.toLocaleString('en-US')} characters of source_text were compared.` } : {}),
  };
}
