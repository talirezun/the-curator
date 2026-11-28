/**
 * src/brain/domain-files.js — the Domain page's Files tab (Pro, phase 3):
 * a READ-ONLY listing of a domain's files that are not wiki pages, and a
 * bounded text read of one of them for the reader.
 *
 * WHAT IS LISTED
 *   raw     regular files directly inside `<domain>/raw/` — the originals an
 *           ingest kept (raw/ is gitignored and never syncs, so another
 *           computer's list can be shorter: that is said on the page).
 *   wiki    `wiki/index.md` and `wiki/log.md`, the app-managed root files.
 *   schema  `<domain>/CLAUDE.md`, the domain's schema.
 *   other   any other `.md` under `wiki/` that is not a page the Pages tab
 *           lists (a stray root note, a nested file), capped.
 *
 * WHAT IS NEVER DONE
 *   · No write, ever: no route that reaches this module changes a byte.
 *   · No symlink is listed or followed: a symlinked FILE is skipped, a
 *     symlinked folder inside wiki/ is not walked, and a `raw/` or `wiki/`
 *     that is itself a link lists nothing (v4.4.0 audit, minor 3: the header
 *     said so before the code did). A raw source is a file this app wrote,
 *     never a link (raw-store.js's rule), and `resolveInsideWiki` refuses a
 *     physical escape.
 *   · A read names a file by the LISTING's own words (area + name), and the
 *     name is re-checked against a fresh listing before it is opened — the
 *     request can only pick, never compose, a path.
 *   · A read returns TEXT only: raw sources go through raw-store.js's
 *     `readRawSourceText` (PDF text layer; binary refused), the rest are read
 *     as UTF-8 and cut at MAX_FILE_BYTES.
 *   · Dot-files are skipped (`.raw-manifest.jsonl`, `.DS_Store`, `.write-lock`).
 *
 * Never throws for an absent folder: a domain with no raw/ has no raw files.
 */

import { readdir, lstat, readFile } from 'fs/promises';
import path from 'path';
import { domainPath, wikiPath, rawPath } from './files.js';
import { resolveInsideWiki } from './wiki-read.js';
import { resolveRawSource, readRawSourceText } from './raw-store.js';

export const MAX_OTHER_FILES = 500;
export const MAX_RAW_FILES = 5000;
export const MAX_FILE_BYTES = 200 * 1024;

const CANONICAL = new Set(['entities', 'concepts', 'summaries']);
const SAFE_DOMAIN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

async function fileFacts(abs) {
  try {
    const st = await lstat(abs);
    if (!st.isFile()) return null;
    return { bytes: st.size, changedAt: st.mtime.toISOString() };
  } catch {
    return null;
  }
}

/** A real folder, not a link to one (lstat: a symlinked raw/ or wiki/ is refused). */
async function isRealDir(abs) {
  try { return (await lstat(abs)).isDirectory(); } catch { return false; }
}

async function listRaw(domain) {
  const dir = rawPath(domain);
  if (!(await isRealDir(dir))) return { files: [], truncated: false };
  let names;
  try { names = await readdir(dir, { withFileTypes: true }); } catch { return { files: [], truncated: false }; }
  const out = [];
  for (const d of names) {
    if (!d.isFile() || d.name.startsWith('.')) continue;
    const facts = await fileFacts(path.join(dir, d.name));
    if (facts) out.push({ area: 'raw', name: d.name, ...facts });
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  const truncated = out.length > MAX_RAW_FILES;
  return { files: truncated ? out.slice(0, MAX_RAW_FILES) : out, truncated };
}

async function listOther(domain) {
  const root = wikiPath(domain);
  const out = [];
  if (!(await isRealDir(root))) return { files: out, truncated: false };
  async function walk(dir, rel) {
    if (out.length > MAX_OTHER_FILES) return;
    let ents;
    try { ents = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name.startsWith('.') || e.isSymbolicLink()) continue;
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) { await walk(path.join(dir, e.name), r); continue; }
      if (!e.isFile() || !/\.md$/i.test(e.name)) continue;
      if (!rel && (e.name === 'index.md' || e.name === 'log.md')) continue;
      // A page the Pages tab lists: directly inside a canonical folder.
      const parts = r.split('/');
      if (parts.length === 2 && CANONICAL.has(parts[0])) continue;
      const facts = await fileFacts(path.join(dir, e.name));
      if (facts) out.push({ area: 'other', name: r, ...facts });
    }
  }
  await walk(root, '');
  out.sort((a, b) => a.name.localeCompare(b.name));
  const truncated = out.length > MAX_OTHER_FILES;
  return { files: truncated ? out.slice(0, MAX_OTHER_FILES) : out, truncated };
}

/** The listing. `{ raw, wiki, schema, other, rawTruncated, otherTruncated }`. */
export async function listDomainFiles(domain) {
  if (typeof domain !== 'string' || !SAFE_DOMAIN.test(domain)) {
    const err = new Error('Unknown domain'); err.status = 400; throw err;
  }
  const raw = await listRaw(domain);
  const wiki = [];
  if (await isRealDir(wikiPath(domain))) for (const name of ['index.md', 'log.md']) {
    const facts = await fileFacts(path.join(wikiPath(domain), name));
    if (facts) wiki.push({ area: 'wiki', name, ...facts });
  }
  const schemaFacts = await fileFacts(path.join(domainPath(domain), 'CLAUDE.md'));
  const other = await listOther(domain);
  return {
    raw: raw.files,
    rawTruncated: raw.truncated,
    wiki,
    schema: schemaFacts ? [{ area: 'schema', name: 'CLAUDE.md', ...schemaFacts }] : [],
    other: other.files,
    otherTruncated: other.truncated,
  };
}

/**
 * One listed file's text. `{ ok, area, name, text, truncated, bytes }` or
 * `{ ok:false, reason, message }` (reason: 'not-listed' | 'binary' | 'unreadable').
 */
export async function readDomainFile(domain, area, name) {
  if (typeof name !== 'string' || !name || name.length > 1024) {
    return { ok: false, reason: 'not-listed', message: 'That file is not in this domain’s list.' };
  }
  const listing = await listDomainFiles(domain);
  const pool = area === 'raw' ? listing.raw : area === 'wiki' ? listing.wiki
    : area === 'schema' ? listing.schema : area === 'other' ? listing.other : [];
  const hit = pool.find((f) => f.name === name);
  if (!hit) return { ok: false, reason: 'not-listed', message: 'That file is not in this domain’s list.' };

  if (area === 'raw') {
    const r = await resolveRawSource(domain, name);
    if (!r.ok) return { ok: false, reason: 'unreadable', message: 'This file could not be opened.' };
    const t = await readRawSourceText(r.absPath);
    if (!t.ok) return { ok: false, reason: t.reason, message: t.message };
    return { ok: true, area, name, text: t.text, truncated: !!t.truncated, bytes: r.bytes };
  }

  const base = area === 'schema' ? domainPath(domain) : wikiPath(domain);
  const abs = resolveInsideWiki(base, name);
  if (!abs) return { ok: false, reason: 'not-listed', message: 'That file is not in this domain’s list.' };
  let st;
  try { st = await lstat(abs); } catch { return { ok: false, reason: 'unreadable', message: 'This file could not be opened.' }; }
  if (!st.isFile()) return { ok: false, reason: 'unreadable', message: 'This file could not be opened.' };
  let buf;
  try { buf = await readFile(abs); } catch { return { ok: false, reason: 'unreadable', message: 'This file could not be opened.' }; }
  const truncated = buf.length > MAX_FILE_BYTES;
  let end = truncated ? MAX_FILE_BYTES : buf.length;
  while (truncated && end > 0 && (buf[end] & 0xc0) === 0x80) end--;
  const text = buf.subarray(0, end).toString('utf8');
  if (text.slice(0, 8192).includes('\u0000')) {
    return { ok: false, reason: 'binary', message: 'This file is binary, not text.' };
  }
  return { ok: true, area, name, text, truncated, bytes: st.size };
}
