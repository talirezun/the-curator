/**
 * Setup installer — The Curator's SECTION of a repository's CLAUDE.md /
 * AGENTS.md (`section-write`), and the `.curator-project` marker beside it.
 *
 * WHAT "THE CURATOR'S SECTION" IS. The composed block itself — the exact text
 * `composeAgentInstructionsFull()` returns for this project (heading "##
 * Working state" and four paragraphs), or exactly one of the KNOWN earlier
 * compositions (`KNOWN_BLOCKS` in agent-instructions.js, rendered for this
 * project). Its "markers" are therefore its own first and last bytes: no
 * extra comment lines are added (Decision J: the section's text is the
 * composition and nothing else), and a section is recognised only when it is
 * BYTE-EQUAL to a known composition — with the heading or without it, with
 * its final line ending or without it, in the file's own line endings.
 * Anything else that looks like a block is the person's text: refused.
 *
 *   no file                              → create it, holding the section
 *   a file with no block                 → append the section after one blank line
 *   a known EARLIER composition, once    → replace exactly those bytes
 *   the current composition              → none
 *   a block that matches nothing known   → refuse `block_edited` (diff for Pro)
 *   two blocks                           → refuse `block_twice`
 *   a block naming another project       → refuse `block_wrong_project`
 *   the section would END past the
 *     harness's cap (Codex 32 KiB,
 *     Antigravity 24,000 bytes)          → refuse `block_cap`
 *   no folder chosen / folder gone       → refuse `repo_not_set` / `repo_missing`
 *   the file or the folder a link        → refuse `symlink`
 *
 * THE PERSON'S BYTES. Everything before and after the replaced range is
 * byte-identical (asserted in the executor on the CURRENT bytes: M9). A UTF-8
 * byte-order mark and CRLF line endings are kept. The app never runs git:
 * the file is changed, never staged or committed.
 *
 * WHERE. Only `<repo>/<CLAUDE.md|AGENTS.md>` and `<repo>/.curator-project`,
 * `repo` being the folder the person chose for this project on this computer
 * (the caller passes it; a request never names a path). The file must sit
 * directly in that folder (its parent's realpath is the folder's realpath).
 */
import * as AI from '../../public/next/shared/agent-instructions.js';
import { analyseInstructionText, compareBlock } from '../setup-check.js';
import { ABSENT, P, decodeUtf8, hasBom, readExact, replaceFile } from './common.js';

/** The block's lead sentence, any whitespace between its words. */
const LEAD_RE = /This\s+repository's\s+working\s+state\s+lives\s+in\s+The\s+Curator/g;

/** The current composition and every known earlier one, for this project, newest first. */
export function knownCompositions({ domain, project, domainNeeded = false }, extra = null) {
  const args = { domain, project, domainNeeded: domainNeeded === true };
  const current = AI.composeAgentInstructionsFull(args);
  const out = [{ id: 'current', text: current, current: true }];
  const list = Array.isArray(extra) ? extra : (Array.isArray(AI.KNOWN_BLOCKS) ? AI.KNOWN_BLOCKS : []);
  for (const e of list) {
    let raw = null;
    if (typeof e === 'string') raw = e;
    else if (e && typeof AI.composeKnownBlock === 'function' && Array.isArray(e.paragraphs)) raw = AI.composeKnownBlock(e);
    else if (e && Array.isArray(e.paragraphs)) raw = `${AI.HEADING}\n\n${e.paragraphs.join('\n')}`;
    if (typeof raw !== 'string' || !raw) continue;
    // Each known version in both renderings: a name found in one domain, and
    // (v4.10.1+) the `and domain "…"` form.
    for (const dn of [false, true]) {
      const text = AI.renderTemplate(raw, { domain, project, domainNeeded: dn });
      if (text !== current && !out.some((o) => o.text === text)) out.push({ id: e.id || e.release || 'known', text, current: false });
    }
  }
  return out;
}

/** The forms a composition can be found in: with/without heading, with/without the last line ending. */
function formsOf(text, eol) {
  const conv = (s) => (eol === '\r\n' ? s.replace(/\r?\n/g, '\r\n') : s);
  const head = `${AI.HEADING}\n\n`;
  const forms = [{ kind: 'full', s: text }];
  if (text.startsWith(head)) forms.push({ kind: 'body', s: text.slice(head.length) });
  const out = [];
  for (const f of forms) {
    out.push({ kind: f.kind, nl: true, s: conv(f.s) });
    if (f.s.endsWith('\n')) out.push({ kind: f.kind, nl: false, s: conv(f.s.slice(0, -1)) });
  }
  return out;
}

/**
 * Does the text between the match and the nearest heading on each side hold
 * MORE of a Curator block (a tool name the block uses)? Then the match is
 * only part of a longer block the person edited — e.g. an earlier, shorter
 * composition matching the first paragraphs of an edited newer one — and
 * replacing just that part would leave a half-old block behind.
 */
const BLOCK_WORDS_RE = /get_project_context|save_working_state|get_working_state|save_foundation|foundations_read|curator-project/;
function partOfLongerBlock(text, start, end) {
  const after = text.slice(end);
  const nextHead = after.search(/^#{1,6}[ \t]/m);
  const tail = nextHead === -1 ? after : after.slice(0, nextHead);
  const before = text.slice(0, start);
  const lines = before.split('\n');
  let k = lines.length - 1;
  while (k >= 0 && !/^#{1,6}[ \t]/.test(lines[k])) k--;
  const head = k < 0 ? before : lines.slice(k + 1).join('\n');
  return BLOCK_WORDS_RE.test(tail) || BLOCK_WORDS_RE.test(head);
}

function occurrences(hay, needle) {
  const at = [];
  let k = hay.indexOf(needle);
  while (k !== -1) { at.push(k); k = hay.indexOf(needle, k + 1); }
  return at;
}

/**
 * The harness configuration folders under home (audit F1): a project's folder
 * is never one of them or inside one. `~/.claude/CLAUDE.md` is Claude Code's
 * GLOBAL memory (every project), `~/.codex` holds Codex's settings, and so on.
 */
export const HARNESS_CONFIG_DIRS = Object.freeze([
  ['.claude'], ['.codex'], ['.gemini'], ['.cursor'], ['.agents'], ['.config', 'opencode'],
]);

/**
 * WHERE a project's folder may NOT be (audit F1), on its REAL path:
 *   - the knowledge folder (`getDomainsDir()`) or inside it — a
 *     domain's CLAUDE.md is its SCHEMA, read into every ingest prompt, a
 *     `shared-*` copy is read-only everywhere, and Backup carries both;
 *   - home itself, or a folder that holds home;
 *   - a harness's own configuration folder under home, or inside one.
 * Returns a refusal code or null. Case is folded on Windows and macOS (their
 * usual file systems ignore it), so a differently-cased path is still caught.
 * A missing `domainsDir` fails closed: the folder cannot be checked, so it is refused.
 */
export function repoPlaceRefusal(repo, { home, domainsDir, platform, io }) {
  const PP = P(platform, typeof repo === 'string' ? repo : '');
  const fold = platform === 'win32' || platform === 'darwin';
  const real = (p) => {
    const f = typeof io.realpathNative === 'function' ? io.realpathNative : io.realpath;
    return f(p);
  };
  const norm = (p) => {
    let r = PP.resolve(p);
    try { r = PP.resolve(real(r)); } catch { /* not there: its own name */ }
    // Strip a trailing separator (a root keeps its own).
    if (r.length > PP.parse(r).root.length && r.endsWith(PP.sep)) r = r.slice(0, -1);
    return fold ? r.toLowerCase() : r;
  };
  // Identity, not spelling (audit 2, N2): the device + inode of a folder, when
  // the disk tells (a macOS firmlink such as /System/Volumes/Data/… and a
  // Windows 8.3 name name the SAME folder as the usual spelling).
  const keyOf = (p) => {
    try {
      const st = io.lstat(p);
      const ino = st && st.ino !== undefined && st.ino !== null ? String(st.ino) : '';
      if (!ino || ino === '0' || st.dev === undefined || st.dev === null) return null;
      return `${String(st.dev)}:${ino}`;
    } catch { return null; }
  };
  const place = (p) => { const n = norm(p); return { n, k: keyOf(n) }; };
  const same = (a, b) => a.n === b.n || (!!a.k && a.k === b.k);
  // `x` and each of its parents, as places (a bounded walk to the root).
  const chain = (p) => {
    const out = [];
    let cur = norm(p);
    for (let i = 0; i < 128; i++) {
      out.push({ n: cur, k: keyOf(cur) });
      const up = PP.dirname(cur);
      if (up === cur) break;
      cur = up;
    }
    return out;
  };
  // Is `inner` equal to or inside `outer`?
  const inside = (innerChain, outer) => innerChain.some((e) => same(e, outer));
  if (typeof repo !== 'string' || !repo) return 'repo_not_set';
  if (platform === 'win32') {
    // Device and extended-length prefixes, and a segment that ends in a dot or a space,
    // are other spellings of a folder that Windows quietly reads as the usual one.
    if (/^[\\/]{2}[?.][\\/]/.test(repo)) return 'repo_odd_path';
    if (repo.split(/[\\/]/).some((seg) => seg !== '.' && seg !== '..' && /[. ]$/.test(seg))) return 'repo_odd_path';
  }
  const rc = chain(repo);
  if (typeof domainsDir !== 'string' || !domainsDir) return 'repo_knowledge_folder';
  // The folder IS the knowledge folder or is inside it. A folder that merely
  // HOLDS it is fine: the writer puts files at the folder's root only (N1).
  if (inside(rc, place(domainsDir))) return 'repo_knowledge_folder';
  if (typeof home === 'string' && home) {
    const hc = chain(home);
    const r = place(repo);
    if (hc.some((e) => same(e, r))) return 'repo_is_home';
    for (const seg of HARNESS_CONFIG_DIRS) {
      if (inside(rc, place(PP.join(home, ...seg)))) return 'repo_harness_folder';
    }
  }
  return null;
}

/**
 * The repository folder as given: `{ok, repo, real}` or a refusal code.
 * `home` and `domainsDir` are the places a project's folder may not be
 * (`repoPlaceRefusal`); the planner always passes them.
 */
export function vetRepo(repo, { io, platform, home = null, domainsDir = null }) {
  const r = vetRepoShape(repo, { io, platform });
  if (!r.ok) return r;
  const why = repoPlaceRefusal(r.real, { home, domainsDir, platform, io }) || repoPlaceRefusal(r.repo, { home, domainsDir, platform, io });
  return why ? { ok: false, reason: why } : r;
}

function vetRepoShape(repo, { io, platform }) {
  const PP = P(platform, typeof repo === 'string' ? repo : '');
  if (typeof repo !== 'string' || !repo) return { ok: false, reason: 'repo_not_set' };
  if (!PP.isAbsolute(repo)) return { ok: false, reason: 'repo_not_set' };
  const resolved = PP.resolve(repo);
  if (PP.parse(resolved).root === resolved) return { ok: false, reason: 'outside_home' };
  let st;
  try { st = io.lstat(resolved); } catch { return { ok: false, reason: 'repo_missing' }; }
  if (st.isSymbolicLink()) {
    // A folder the person chose may be reached through a link; its target must be a folder.
    let real;
    try { real = io.realpath(resolved); } catch { return { ok: false, reason: 'repo_missing' }; }
    let rst;
    try { rst = io.lstat(real); } catch { return { ok: false, reason: 'repo_missing' }; }
    if (!rst.isDirectory()) return { ok: false, reason: 'repo_missing' };
    return { ok: true, repo: resolved, real };
  }
  if (!st.isDirectory()) return { ok: false, reason: 'repo_missing' };
  let real = resolved;
  try { real = io.realpath(resolved); } catch { /* keep */ }
  return { ok: true, repo: resolved, real };
}

/**
 * Plan the section for one file. Returns a partial item:
 * `{action, reason?, basis, diff?, _range: {start, end}, _insert: Buffer, _next: Buffer}`.
 * Offsets are BYTES of the current file.
 */
export function planSection({ file, domain, project, domainNeeded, cap = null, io, platform, known = null }) {
  const cur = readExact(file, io, { platform });
  if (cur.state === 'cant-read') return { action: 'refuse', reason: cur.reason, basis: cur.sha };
  const comps = knownCompositions({ domain, project, domainNeeded }, known);
  const current = comps[0].text;
  const finish = (oldBytes, start, end, insertText, bom) => {
    const insert = Buffer.from(insertText, 'utf8');
    const next = Buffer.concat([oldBytes.subarray(0, start), insert, oldBytes.subarray(end)]);
    const endBytes = start + insert.length;
    return { insert, next, endBytes, bom };
  };
  if (cur.state === 'missing') {
    const f = finish(Buffer.alloc(0), 0, 0, current, false);
    if (cap && f.endBytes > cap) return { action: 'refuse', reason: 'block_cap', basis: ABSENT };
    return { action: 'add', basis: ABSENT, diff: { before: null, after: current }, _range: { start: 0, end: 0 }, _insert: f.insert, _next: f.next, _create: true };
  }
  const bytes = cur.bytes;
  const bom = hasBom(bytes);
  const body = bom ? bytes.subarray(3) : bytes;
  const text = decodeUtf8(body);
  if (text === null) return { action: 'refuse', reason: 'unreadable_text', basis: cur.sha };
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const offset = bom ? 3 : 0;
  const byteAt = (charIdx) => offset + Buffer.byteLength(text.slice(0, charIdx), 'utf8');
  const leads = text.match(LEAD_RE) || [];
  if (leads.length > 1) return { action: 'refuse', reason: 'block_twice', basis: cur.sha };
  const a = analyseInstructionText(text, { domain, project });
  if (a.hasBlock && a.wrongProject) return { action: 'refuse', reason: 'block_wrong_project', basis: cur.sha };

  // A known composition, exactly once? (Longest forms first: the full form
  // with its line ending wins over the bare body.)
  const hits = [];
  for (const c of comps) {
    for (const f of formsOf(c.text, eol)) {
      const at = occurrences(text, f.s);
      if (at.length) hits.push({ comp: c, form: f, at });
    }
  }
  hits.sort((x, y) => y.form.s.length - x.form.s.length);
  if (hits.length) {
    const h = hits[0];
    if (h.at.length > 1) return { action: 'refuse', reason: 'block_twice', basis: cur.sha };
    if (partOfLongerBlock(text, h.at[0], h.at[0] + h.form.s.length)) {
      return { action: 'refuse', reason: 'block_edited', basis: cur.sha, blockDiff: a.blockDiff || null, copyText: current };
    }
    if (h.comp.current) {
      const endBytes = byteAt(h.at[0] + h.form.s.length);
      if (cap && endBytes > cap) return { action: 'refuse', reason: 'block_cap', basis: cur.sha };
      return { action: 'none', basis: cur.sha };
    }
    // Replace exactly those bytes with the current composition in the SAME form.
    const want = formsOf(current, eol).find((f) => f.kind === h.form.kind && f.nl === h.form.nl);
    const start = byteAt(h.at[0]);
    const end = byteAt(h.at[0] + h.form.s.length);
    const f = finish(bytes, start, end, want.s, bom);
    if (cap && f.endBytes > cap) return { action: 'refuse', reason: 'block_cap', basis: cur.sha };
    return {
      action: 'update', basis: cur.sha, replaces: h.comp.id,
      diff: { before: h.form.s, after: want.s },
      _range: { start, end }, _insert: f.insert, _next: f.next,
    };
  }
  if (a.hasBlock) {
    // The person's text inside (or around) the block: never ours to change.
    let diff = a.blockDiff || null;
    if (!diff && a.blockStart !== null) {
      try { diff = compareBlock(AI.renderTemplate(AI.TEMPLATE, { domain, project }), text.slice(a.blockStart, a.blockEnd), {}).diff; } catch { diff = null; }
    }
    return { action: 'refuse', reason: 'block_edited', basis: cur.sha, blockDiff: diff, copyText: current };
  }
  // Append after one blank line.
  let sep = '';
  if (text.length) sep = text.endsWith(eol + eol) || text.endsWith('\n\n') ? '' : text.endsWith('\n') ? eol : eol + eol;
  const insertText = sep + formsOf(current, eol)[0].s;
  const f = finish(bytes, bytes.length, bytes.length, insertText, bom);
  if (cap && f.endBytes > cap) return { action: 'refuse', reason: 'block_cap', basis: cur.sha };
  return { action: 'add', basis: cur.sha, diff: { before: null, after: current }, _range: { start: bytes.length, end: bytes.length }, _insert: f.insert, _next: f.next };
}

/** Execute: the person's bytes outside the range asserted on the CURRENT file (M9), then the shared write. */
export function execSection(item, ctx) {
  return replaceFile(item, item._next, (cur, next) => {
    const old = cur.state === 'ok' ? cur.bytes : Buffer.alloc(0);
    const { start, end } = item._range;
    if (end > old.length || start > end) return { reason: 'config_changed' };
    const ins = item._insert;
    if (next.length !== old.length - (end - start) + ins.length) return { reason: 'structure_changed' };
    if (!next.subarray(0, start).equals(old.subarray(0, start))) return { reason: 'structure_changed' };
    if (!next.subarray(start + ins.length).equals(old.subarray(end))) return { reason: 'structure_changed' };
    if (!next.subarray(start, start + ins.length).equals(ins)) return { reason: 'structure_changed' };
    return null;
  }, { ...ctx, newMode: 0o644 });
}

/** The marker line (the store's `markerLine`: `domain/project`). */
export function markerLineFor(domain, project) { return `${domain}/${project}`; }

/**
 * Plan `.curator-project`: absent → add (one line); present naming this
 * project → none; naming another → refuse `marker_wrong_project`.
 */
export function planMarker({ file, domain, project, io, platform }) {
  const cur = readExact(file, io, { platform, maxBytes: 64 * 1024 });
  if (cur.state === 'cant-read') return { action: 'refuse', reason: cur.reason, basis: cur.sha };
  const line = markerLineFor(domain, project);
  if (cur.state === 'missing') {
    const next = Buffer.from(`${line}\n`, 'utf8');
    return { action: 'add', basis: ABSENT, diff: { before: null, after: line }, _next: next, _create: true };
  }
  const text = decodeUtf8(hasBom(cur.bytes) ? cur.bytes.subarray(3) : cur.bytes);
  if (text === null) return { action: 'refuse', reason: 'unreadable_text', basis: cur.sha };
  const first = (text.split(/\r?\n/).map((s) => s.trim()).find(Boolean) || '');
  const names = new Set(domain === project ? [domain, `${domain}/${domain}`] : [project, `${domain}/${project}`]);
  if (names.has(first)) return { action: 'none', basis: cur.sha };
  return { action: 'refuse', reason: first ? 'marker_wrong_project' : 'unreadable_text', basis: cur.sha };
}

/** Execute the marker: create only (an existing marker is never rewritten). */
export function execMarker(item, ctx) {
  return replaceFile(item, item._next, (cur) => (cur.state !== 'missing' ? { reason: 'config_changed' } : null), { ...ctx, newMode: 0o644 });
}
