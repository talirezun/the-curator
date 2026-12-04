/**
 * src/brain/raw-names.js — v4.12.0 (C-12): putting right the original-file
 * names an older upload garbled.
 *
 * Before v4.11.2 the upload routes read a file name's UTF-8 bytes as latin1,
 * so "Block Labs’ OCC.pdf" landed in raw/ as "Block Labsâ\u0080\u0099 OCC.pdf"
 * (the bytes c3 a2 c2 80 c2 99). The upload is fixed; this module finds the
 * names already garbled, previews the repair, and applies it only when the
 * user presses Fix with the preview's basis. Never automatic.
 *
 * Write surfaces, all guarded and all inside ONE Health undo record per domain:
 *   1. raw-store.js renameRawSource — the only path that renames in raw/
 *      (recorded as a rename entry first; no-clobber link + unlink);
 *   2. raw-store.js appendManifestRecord — one NEW record per file
 *      (`filename: to`, `renamedFrom: from`); old lines stay (OQ-4: append);
 *   3. each summary whose frontmatter `source:` is exactly the old name gets
 *      that ONE line changed through writeFileAtomic; every other byte must be
 *      identical or the summary is left alone and named.
 * raw/ is git-ignored, so the rename itself never travels; the manifest and the
 * summaries are ordinary modifications for Sync.
 */
import path from 'path';
import { createHash } from 'crypto';
import { readdir, readFile, lstat } from 'fs/promises';
import { listDomains, rawPath, wikiPath, isDomainReadonly } from './files.js';
import {
  sanitiseSourceName, resolveRawSource, renameRawSource, findManifestRecord,
  appendManifestRecord, manifestFilePath,
} from './raw-store.js';
import { writeFileAtomic } from './atomic-write.js';
import { withHealthUndo, undoHealthChange, discardUndoneChange } from './health-undo.js';
import { isDomainActive } from './write-registry.js';

// C0, DEL, C1, the bidi controls, the replacement character.
const BAD_IN_REPAIR_RE = /[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩�]/u;

/**
 * The repaired name for a garbled one, or null when the name is not garbled.
 * Garbled = every code point ≤ U+00FF, at least one ≥ U+0080, its latin1 bytes
 * decode as valid UTF-8 to a DIFFERENT string with no U+FFFD and no control,
 * which passes sanitiseSourceName. No normalisation: the bytes the browser sent
 * are restored as they were. "café.pdf" (a lone 0xE9) is not garbled.
 */
export function repairedName(name) {
  if (typeof name !== 'string' || !name) return null;
  let high = false;
  for (const ch of name) {
    const cp = ch.codePointAt(0);
    if (cp > 0xff) return null;
    if (cp >= 0x80) high = true;
  }
  if (!high) return null;
  let out;
  try { out = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(name, 'latin1')); }
  catch { return null; }
  if (out === name || BAD_IN_REPAIR_RE.test(out)) return null;
  if (sanitiseSourceName(out) !== out) return null;
  return out;
}

const SUMMARY_SCAN_MAX = 20000;

/** The frontmatter `source:` line of a summary, as {index, value, quote}, or null. */
function sourceLine(lines) {
  if (lines[0] !== '---') return null;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === '---') return null;
    // Trailing spaces or tabs are kept as they were (`tail`), never part of
    // the name: raw-store's reader trims them, so a `source:` line with a
    // trailing space names the same file and is updated too (audit L5).
    const m = lines[i].match(/^source:([ \t]*)(.*?)([ \t]*)$/);
    if (!m) continue;
    let v = m[2];
    let quote = '';
    if (v.length >= 2 && (v[0] === '"' || v[0] === "'") && v[v.length - 1] === v[0]) { quote = v[0]; v = v.slice(1, -1); }
    return { index: i, value: v, quote, gap: m[1], tail: m[3] };
  }
  return null;
}

/** Summaries in a domain keyed by their exact `source:` value. Bounded; never throws. */
async function summariesBySource(domain) {
  const dir = path.join(wikiPath(domain), 'summaries');
  const out = new Map();
  let names;
  try { names = await readdir(dir); } catch { return out; }
  let n = 0;
  for (const name of names.sort()) {
    if (!name.endsWith('.md') || ++n > SUMMARY_SCAN_MAX) continue;
    const abs = path.join(dir, name);
    let text;
    try {
      const st = await lstat(abs);
      if (!st.isFile()) continue;
      text = await readFile(abs, 'utf8');
    } catch { continue; }
    const lines = text.split('\n');
    const src = sourceLine(lines);
    if (!src || !src.value) continue;
    const rel = 'summaries/' + name;
    if (!out.has(src.value)) out.set(src.value, []);
    out.get(src.value).push({ rel, abs, sha: sha256(text), text });
  }
  return out;
}

function sha256(x) { return createHash('sha256').update(x).digest('hex'); }

/**
 * How many original-file names in a domain's raw/ are garbled — a readdir only
 * (the Health tab's quiet row). null when it could not be counted.
 */
export async function countGarbledNames(domain) {
  let names;
  try { names = await readdir(rawPath(domain)); }
  catch (err) { return err && err.code === 'ENOENT' ? 0 : null; }
  return names.filter((n) => repairedName(n) !== null).length;
}

/**
 * The plan for one domain or every non-mirror domain.
 * @returns {Promise<{items, count, fixable, basis}>}
 */
export async function planRawNames({ domain = null, ignoreBusy = false } = {}) {
  let domains;
  if (domain) {
    const all = await listDomains();
    if (!all.includes(domain)) {
      const e = new Error('No domain by that name.'); e.status = 404; e.code = 'unknown-domain'; throw e;
    }
    domains = [domain];
  } else {
    domains = await listDomains();
  }
  const items = [];
  for (const d of domains) {
    const readonly = await isDomainReadonly(d);
    if (readonly && !domain) continue;            // mirrors are never in an all-domains plan
    let names;
    try { names = await readdir(rawPath(d)); } catch { continue; }
    const garbled = names.filter((n) => repairedName(n) !== null).sort();
    if (!garbled.length) continue;
    const bySource = await summariesBySource(d);
    const busy = !ignoreBusy && isDomainActive(d);
    // R4 (fix round 2): a raw/ that is a link (to another folder, another
    // disk) is never renamed through: every name in it is skipped, in plain
    // words, never previewed as fixable.
    let rawIsLink = false;
    try { rawIsLink = (await lstat(rawPath(d))).isSymbolicLink(); } catch { rawIsLink = true; }
    let manifestSize = null;
    try { manifestSize = (await lstat(manifestFilePath(d))).size; } catch { manifestSize = null; }
    for (const from of garbled) {
      const to = repairedName(from);
      const sums = bySource.get(from) || [];
      const mentioned = sums.filter((s) => s.text.split('\n').filter((l) => l.includes(from)).length > 1).length;
      let skip = null;
      let bytes = null;
      let fileKey = null;
      const res = await resolveRawSource(d, from);
      if (readonly) skip = 'read-only';
      else if (rawIsLink) skip = 'raw-is-link';
      // A name with a leading or trailing space (a garbled "à" ends in a
      // non-breaking space) cannot be opened by its exact name: said in
      // plain words, never as "not a plain file" (audit L6).
      else if (sanitiseSourceName(from) !== from) skip = 'name-has-edge-space';
      else if (!res.ok) skip = 'not-a-file';
      if (res.ok) {
        bytes = res.bytes;
        try {
          const st = await lstat(res.absPath, { bigint: true });
          fileKey = `${st.size}:${st.mtimeNs}`;
        } catch { skip = skip || 'not-a-file'; }
      }
      if (!skip) {
        try { await lstat(path.join(rawPath(d), to)); skip = 'target-exists'; }
        catch (err) { if (err.code !== 'ENOENT') skip = 'target-exists'; }
      }
      if (!skip && busy) skip = 'domain-busy';
      items.push({
        domain: d, from, to, bytes,
        summaries: sums.map((s) => s.rel),
        mentionedInText: mentioned,
        skip,
        _key: [d, from, to, fileKey, ...sums.map((s) => s.rel + '=' + s.sha), 'manifest=' + manifestSize].join('\u0000'),
      });
    }
  }
  const fixable = items.filter((i) => i.skip === null);
  const basis = 'rn-' + sha256(fixable.map((i) => i._key).join('\u0001')).slice(0, 40);
  return {
    items: items.map(({ _key, ...rest }) => rest),
    count: items.length,
    fixable: fixable.length,
    basis,
    _fixable: fixable,
  };
}

/** The route's public shape of a plan. */
export function publicPlan(plan) {
  return { items: plan.items, count: plan.count, fixable: plan.fixable, basis: plan.basis };
}

/**
 * Change exactly the `source:` value of one summary; every other byte stays.
 * Returns the new text, or null when that cannot be proven.
 */
export function rewriteSourceLine(text, from, to) {
  const lines = text.split('\n');
  const src = sourceLine(lines);
  if (!src || src.value !== from) return null;
  const next = lines.slice();
  next[src.index] = 'source:' + src.gap + src.quote + to + src.quote + src.tail;
  const out = next.join('\n');
  // Guard: the same number of lines, and only that one differs.
  const a = text.split('\n');
  const b = out.split('\n');
  if (a.length !== b.length) return null;
  for (let i = 0; i < a.length; i++) {
    if (i === src.index) continue;
    if (a[i] !== b[i]) return null;
  }
  return out;
}

/**
 * Apply the plan for one domain inside ONE Health undo record. The caller
 * holds the domain's write registration and file lock and has checked the
 * basis. All-or-nothing: an error after the first rename undoes the record.
 */
export async function applyDomainRenames(domain, items) {
  const skipped = [];
  const summaryNotes = [];
  let fixed = 0;
  const run = async () => {
    for (const it of items) {
      const r = await renameRawSource(domain, it.from, it.to);
      if (!r.ok) {
        if (r.reason === 'target-exists' || r.reason === 'missing' || r.reason === 'not-a-file') {
          skipped.push({ domain, from: it.from, reason: r.reason });
          continue;
        }
        const e = new Error(`Could not rename ${it.from}: ${r.reason}.`);
        e.code = 'rename-failed';
        throw e;
      }
      const prev = await findManifestRecord(domain, it.from);
      const appended = await appendManifestRecord(domain, {
        ...(prev || {}),
        filename: it.to,
        sha256: (prev && prev.sha256) || r.sha256,
        bytes: (prev && Number.isFinite(prev.bytes)) ? prev.bytes : r.bytes,
        renamedFrom: it.from,
      });
      if (!appended) {
        const e = new Error('Could not add the new name to the originals list.');
        e.code = 'manifest-failed';
        throw e;
      }
      for (const rel of it.summaries) {
        const abs = path.join(wikiPath(domain), ...rel.split('/'));
        let text;
        try { text = await readFile(abs, 'utf8'); } catch { summaryNotes.push({ domain, summary: rel, reason: 'unreadable' }); continue; }
        const out = rewriteSourceLine(text, it.from, it.to);
        if (out === null) { summaryNotes.push({ domain, summary: rel, reason: 'source-line-changed' }); continue; }
        await writeFileAtomic(abs, out, 'utf8');
      }
      fixed++;
    }
    return { fixed };
  };
  const meta = {
    kind: 'raw-rename',
    title: () => `Fixed ${fixed} garbled file name${fixed === 1 ? '' : 's'}`,
  };
  try {
    const result = await withHealthUndo(domain, meta, run);
    return { fixed, skipped, summaryNotes, undo: result && result.undo ? { domain, id: result.undo.id } : null };
  } catch (err) {
    // All-or-nothing: put back what this domain's record holds.
    if (err && err.undo && err.undo.id) {
      try {
        await undoHealthChange(domain, err.undo.id);
        // Its net effect is nothing now: never a row in Recent changes that
        // reads "Fixed 0 garbled file names · undone" (audit F5).
        await discardUndoneChange(domain, err.undo.id).catch(() => false);
        err.rolledBack = true;
      } catch (e2) { console.error('[raw-names] could not put a failed rename back:', e2.message); err.undoFailed = true; }
    }
    throw err;
  }
}
