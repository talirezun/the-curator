/**
 * Setup installer — The Curator's SECTION of a repository's CLAUDE.md /
 * AGENTS.md (`section-write`), and the `.curator-project` marker beside it.
 *
 * WHAT "THE CURATOR'S SECTION" IS (v4.17.1, owner decision R4/A30). The
 * short, stable section `composeProjectSection()` returns for this project
 * (heading "## Working state" and six lines: which project, call
 * get_project_context first and follow what it returns). The full agent
 * instructions are no longer in the file: get_project_context delivers them
 * every session. A section is found by the ONE classifier,
 * `classifySection()` in setup-check.js — the overview, the scan and the
 * file reader ask the same function, so they can never disagree (B4):
 *
 *   no file                              → create it, holding the section
 *   a file with no section               → append the section after one blank line
 *   the current section (any whitespace) → none
 *   any EARLIER text this app ever wrote
 *     (KNOWN_BLOCKS, every release, any
 *     whitespace or line breaks), alone
 *     or with the person's words added   → update: replace exactly that range;
 *                                          added words are listed (`additions`)
 *                                          and KEPT, whole, each as a paragraph
 *                                          after the short section (v4.17.1,
 *                                          review M1: never removed)
 *   working-state text the app never
 *     wrote (the person's own)           → none `block_custom` (v4.17.1, B1:
 *                                          never a need, never a dead end — the
 *                                          person's words stay); with
 *                                          `replaceCustom` and a section under
 *                                          its own heading, replace that section
 *   two sections                         → refuse `block_twice`
 *   a section naming another project     → refuse `block_wrong_project`,
 *                                          unless that is this project's own
 *                                          former name (v4.20.0, F62: renamed):
 *                                          then it is an update like any other
 *   the section would END past the
 *     harness's cap (Codex 32 KiB,
 *     Antigravity 24,000 bytes)          → refuse `block_cap`
 *   no folder chosen / folder gone       → refuse `repo_not_set` / `repo_missing`
 *   the file a link to another
 *     instruction file in the same folder → none `via_link` (B2, v4.17.1: it
 *                                          gets the same section through its
 *                                          target; the link is never touched)
 *   the file or the folder another link  → refuse `symlink`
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
import { classifySection, domainRenderings, importsFile } from '../setup-check.js';
import { instructionNamesFor } from '../harness-locations.js';
import { wasNamed, nameIsGone } from '../project-names.js';
import { ABSENT, P, decodeUtf8, hasBom, readExact, replaceFile } from './common.js';

/** The current section for this project (heading, blank line, six lines; LF; final newline). */
export function currentSection({ domain, project, domainNeeded = false }) {
  return AI.composeProjectSection({ domain, project, domainNeeded: domainNeeded === true });
}

/**
 * The current section and every earlier composition, for this project, newest
 * first (whole compositions only, both renderings) — for suites and the file
 * reader. `extra` is ignored (kept for the old signature).
 */
export function knownCompositions({ domain, project, domainNeeded = false }, extra = null) {
  void extra;
  const current = currentSection({ domain, project, domainNeeded });
  const out = [{ id: 'current', text: current, current: true }];
  for (const e of AI.KNOWN_BLOCKS) {
    const raw = AI.composeKnownBlock(e);
    // v4.18.0 (P11): every domain rendering the classifier knows, the owner's domain note included.
    for (const r of domainRenderings(raw, { domain, project })) {
      const text = r.text;
      if (!out.some((o) => o.text === text)) out.push({ id: e.id, text, current: false });
    }
  }
  return out;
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

/** The instruction files a link in a project's folder may point at (B2). */
export const LINKABLE_FILES = Object.freeze(['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']);

/**
 * Where a link in the project's folder points (B2), read-only:
 * {inside, name, path} — `inside` when its real target sits directly in the
 * folder's real path (`repo`, else the link's own folder), `name` when that
 * target is one of LINKABLE_FILES.
 */
export function linkTargetIn(file, { io, platform, repo = null }) {
  try {
    const PP = P(platform, file);
    const rp = typeof io.realpath === 'function' ? io.realpath : (x) => x;
    const real = rp(file);
    const root = rp(repo || PP.dirname(file));
    if (PP.dirname(real) !== root) return { inside: false, name: null, path: real };
    const base = PP.basename(real);
    return { inside: true, name: LINKABLE_FILES.includes(base) ? base : null, path: real };
  } catch { return { inside: false, name: null, path: null }; }
}

/**
 * Plan the section for one file. Returns a partial item:
 * `{action, reason?, basis, diff?, replaces?, additions?, _range: {start, end}, _insert: Buffer, _next: Buffer}`.
 * Offsets are BYTES of the current file. `replaceCustom` (the person chose it
 * in the preview) lets a custom section under its own heading be replaced.
 */
export function planSection({ file, domain, project, domainNeeded, cap = null, io, platform, replaceCustom = false, repo = null }) {
  const cur = readExact(file, io, { platform });
  if (cur.state === 'cant-read' && cur.reason === 'symlink') {
    // B2 (v4.17.1): AGENTS.md → CLAUDE.md in the same folder reads what its
    // target holds: nothing to do to the link, the section reaches it there.
    const link = linkTargetIn(file, { io, platform, repo });
    if (link.inside && link.name && link.name !== P(platform, file).basename(file)) return { action: 'none', reason: 'via_link', linkTo: link.name, basis: null };
  }
  if (cur.state === 'cant-read') return { action: 'refuse', reason: cur.reason, basis: cur.sha };
  const current = currentSection({ domain, project, domainNeeded });
  const finish = (oldBytes, start, end, insertText) => {
    const insert = Buffer.from(insertText, 'utf8');
    const next = Buffer.concat([oldBytes.subarray(0, start), insert, oldBytes.subarray(end)]);
    return { insert, next, endBytes: start + insert.length };
  };
  if (cur.state === 'missing') {
    const f = finish(Buffer.alloc(0), 0, 0, current);
    if (cap && f.endBytes > cap) return { action: 'refuse', reason: 'block_cap', basis: ABSENT };
    return { action: 'add', basis: ABSENT, diff: { before: null, after: current }, _range: { start: 0, end: 0 }, _insert: f.insert, _next: f.next, _create: true };
  }
  const bytes = cur.bytes;
  const bom = hasBom(bytes);
  const body = bom ? bytes.subarray(3) : bytes;
  const text = decodeUtf8(body);
  if (text === null) return { action: 'refuse', reason: 'unreadable_text', basis: cur.sha };
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const conv = (t) => (eol === '\r\n' ? t.replace(/\r?\n/g, '\r\n') : t);
  const offset = bom ? 3 : 0;
  // The classifier reads LF text; its offsets map back to this file's own characters.
  const norm = text.replace(/\r\n/g, '\n');
  const rawAt = (k) => {
    if (norm === text) return k;
    let n = 0;
    let i = 0;
    for (; i < text.length && n < k; i++) if (!(text[i] === '\r' && text[i + 1] === '\n')) n++;
    return i;
  };
  const byteAt = (charIdx) => offset + Buffer.byteLength(text.slice(0, charIdx), 'utf8');
  let k = classifySection(norm, { domain, project, domainNeeded: domainNeeded === true });
  // v4.20.0 (F62): the project was renamed. Read as the section it was, so the person's own words in it are known and kept.
  let renamed = false;
  // v4.21.0 (F7): a section that names a project gone from this computer is read the same way, so the previewed step can replace it.
  if (k.state === 'wrong-project' && (wasNamed(domain, project, k.namesProject) || nameIsGone(domain, k.namesProject))) {
    const old = k.namesProject.split('/').pop();
    for (const needed of [domainNeeded === true, domainNeeded !== true]) {
      const was = classifySection(norm, { domain, project: old, domainNeeded: needed });
      if (/^(current|known)(-edited)?$/.test(was.state)) { k = was; renamed = true; if (/^current/.test(was.state)) break; }
    }
  }
  if (k.state === 'wrong-project') return { action: 'refuse', reason: 'block_wrong_project', basis: cur.sha };
  if (k.state === 'twice') return { action: 'refuse', reason: 'block_twice', basis: cur.sha };
  if (!renamed && (k.state === 'current' || k.state === 'current-edited')) {
    if (cap && byteAt(rawAt(k.end)) > cap) return { action: 'refuse', reason: 'block_cap', basis: cur.sha };
    return { action: 'none', basis: cur.sha, ...(k.state === 'current-edited' ? { edited: true } : {}) };
  }
  const replace = (why, extra = {}, keep = []) => {
    const start = byteAt(rawAt(k.start));
    const end = byteAt(rawAt(k.end));
    const withHeading = k.heading || why === 'custom';
    // v4.17.1 (review M1): words the person added inside an older section are
    // KEPT, whole and as written, each as its own paragraph after the short
    // section — an update never removes the person's text.
    const kept = keep.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim());
    const want = conv([(withHeading ? current : current.slice(AI.HEADING.length + 2)).replace(/\n$/, ''), ...kept].join('\n\n'));
    const f = finish(bytes, start, end, want);
    if (cap && f.endBytes > cap) return { action: 'refuse', reason: 'block_cap', basis: cur.sha };
    // v4.18.0 (P11): the guard — never change a word outside the section
    // except to keep the additions the preview lists.
    const shown = why === 'known' && k.additions ? k.additions.map((x) => x.text) : [];
    if (!outsideKept({ oldNorm: norm, oldRange: [k.start, k.end], next: f.next, bom, kept, shown, opts: { domain, project, domainNeeded: domainNeeded === true } })) {
      return { action: 'refuse', reason: 'outside_changed', basis: cur.sha };
    }
    return {
      action: 'update', basis: cur.sha, replaces: k.id || why,
      diff: { before: text.slice(rawAt(k.start), rawAt(k.end)), after: want },
      ...extra,
      _range: { start, end }, _insert: f.insert, _next: f.next,
    };
  };
  if (renamed || k.state === 'known' || k.state === 'known-edited') {
    return replace('known', {
      ...(k.additions && k.additions.length ? { additions: k.additions.map((x) => ({ text: x.text, ...(x.negation ? { negation: true } : {}) })), keepsWords: true } : {}),
      ...(k.antigravity ? { antigravity: true } : {}),
      // v4.21.0 (F6): the section named the project's earlier (or a gone) name: the marker is planned with it.
      ...(renamed ? { renamed: true } : {}),
    }, /-edited$/.test(k.state) && Array.isArray(k.addedRaw) ? k.addedRaw : []);
  }
  if (k.state === 'custom') {
    if (replaceCustom === true && k.replaceable) return replace('custom', { replacesCustom: true });
    // B1 (v4.17.1, owner decision A30): the person's own working-state text
    // already points the agent at The Curator, and get_project_context
    // delivers the rest — not a need, so the plan has nothing to do here
    // (never a refusal the person cannot act on). Their words stay as they are.
    return { action: 'none', reason: 'block_custom', custom: true, basis: cur.sha, replaceable: k.replaceable === true, copyText: current };
  }
  // No section: append after one blank line.
  let sep = '';
  if (text.length) sep = text.endsWith(eol + eol) || text.endsWith('\n\n') ? '' : text.endsWith('\n') ? eol : eol + eol;
  const insertText = sep + conv(current);
  const f = finish(bytes, bytes.length, bytes.length, insertText);
  if (cap && f.endBytes > cap) return { action: 'refuse', reason: 'block_cap', basis: cur.sha };
  return { action: 'add', basis: cur.sha, diff: { before: null, after: current }, _range: { start: bytes.length, end: bytes.length }, _insert: f.insert, _next: f.next };
}

/** The one line of a file that only leads to another: Claude Code reads CLAUDE.md and, with this line, that file too. */
export const leadLine = (to) => `@${to}`;

/**
 * v4.26.0: plan a file that LEADS to the one that holds the section (CLAUDE.md with `@AGENTS.md`), never a second copy of it.
 * Not there → made with that one line. There, and it leads already or holds a section of its own → nothing. Else the line is
 * added after its last one. The same item shape as `planSection`, so the same writer, backup and Undo carry it out.
 * v4.26.1: "leads already" is the check's own reading (setup-check.js importsFile: a line inside code or a comment is none).
 * A text in which a new line would not be read either (an open code block, too many imports) gets the section itself (`own`).
 */
export function planLead({ file, to, domain, project, domainNeeded, io, platform, repo = null }) {
  const own = planSection({ file, domain, project, domainNeeded, io, platform, repo });
  if (own.action !== 'add') return own.action === 'update' ? { action: 'none', basis: own.basis } : own;
  const line = leadLine(to);
  if (own.basis === ABSENT) return { ...own, diff: { before: null, after: `${line}\n` }, _insert: Buffer.from(`${line}\n`), _next: Buffer.from(`${line}\n`) };
  const old = readExact(file, io, { platform });
  if (old.state !== 'ok' || old.sha !== own.basis) return { action: 'refuse', reason: 'config_changed', basis: own.basis };
  const text = decodeUtf8(old.bytes);
  if (importsFile(text, to)) return { action: 'none', basis: own.basis };
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const insert = Buffer.from(`${!text || text.endsWith(eol + eol) ? '' : text.endsWith('\n') ? eol : eol + eol}${line}${eol}`);
  if (!importsFile(text + insert.toString('utf8'), to)) return { ...own, own: true };
  return { ...own, diff: { before: null, after: `${line}\n` }, _insert: insert, _next: Buffer.concat([old.bytes, insert]) };
}

/** The smallest size limit of the harnesses that read `name`, or null. */
export function capFor(harnesses, name, locations = { instructionNamesFor }) {
  let cap = null;
  for (const h of harnesses || []) {
    const f = locations && typeof locations.instructionNamesFor === 'function' ? locations.instructionNamesFor(h === 'claude-desktop' ? 'claude-code' : h) : null;
    if (f && Array.isArray(f.names) && f.names.includes(name) && Number.isInteger(f.cap) && (cap === null || f.cap < cap)) cap = f.cap;
  }
  return cap;
}

/**
 * v4.26.1: may CLAUDE.md lead to AGENTS.md? Only when AGENTS.md holds this project's section already, or this run (`inRun`)
 * writes it there. A file that is refused (its size limit, another project's section, not readable text, `mayCreate` false:
 * it is on the remote), a link, or one nobody writes leads nowhere: CLAUDE.md then gets the section itself.
 */
export function agentsHolds({ repo, inRun = false, mayCreate = true, cap = null, domain, project, domainNeeded, io, platform, repoReal = null }) {
  const at = { file: P(platform, repo).join(repo, 'AGENTS.md'), domain, project, domainNeeded: domainNeeded === true, io, platform, repo: repoReal || repo };
  const now = planSection(at);
  if (now.action === 'none') return now.reason !== 'via_link';
  if (now.action === 'refuse' || (!inRun && now.action === 'add')) return false;
  if (!inRun) return true;   // an earlier section still works
  if (now.basis === ABSENT && !mayCreate) return false;
  return planSection({ ...at, cap }).action !== 'refuse' || now.action === 'update';
}

const wsc = (t) => String(t).replace(/\s+/g, ' ').trim();

/**
 * v4.18.0 (P11) — THE GUARD over every update. After the update, the text
 * outside the new section must equal the text outside the old section, plus
 * only the kept additions the preview showed (each kept paragraph must be
 * one the card listed, whitespace aside). The new file is classified again
 * by the one classifier, so a section that would not read as the current
 * one, a word lost before it, or a word left behind after it (P11: a
 * dangling domain note) refuses the write: `outside_changed`. Pure.
 */
export function outsideKept({ oldNorm, oldRange, next, bom = false, kept = [], shown = [], opts }) {
  const nextText = decodeUtf8(bom ? next.subarray(3) : next);
  if (nextText === null) return false;
  const nn = nextText.replace(/\r\n/g, '\n');
  const k2 = classifySection(nn, opts);
  if (!(k2.state === 'current' || k2.state === 'current-edited') || !Number.isInteger(k2.start) || !Number.isInteger(k2.end)) return false;
  const [s0, e0] = oldRange;
  if (nn.slice(0, k2.start) !== oldNorm.slice(0, s0)) return false;
  const oldAfter = oldNorm.slice(e0);
  const newAfter = nn.slice(k2.end);
  if (!newAfter.endsWith(oldAfter)) return false;
  const extra = newAfter.slice(0, newAfter.length - oldAfter.length);
  const want = kept.map(wsc).filter(Boolean);
  // The extra text is exactly the kept paragraphs (or, when they hold the
  // section's own words, inside the edited section itself)…
  if (wsc(extra) !== wsc(want.join(' '))) {
    if (wsc(extra) !== '' || k2.state !== 'current-edited') return false;
    const inside = wsc(nn.slice(k2.start, k2.end));
    if (!want.every((t) => inside.includes(t))) return false;
  }
  // …and each one is an addition the card listed (a long one shown cut, '…').
  const listed = shown.map(wsc);
  const isListed = (t) => listed.some((x) => x === t || (x.includes('…') && x.split('…').filter(Boolean).every((part) => t.includes(part.trim()))));
  return want.every(isListed);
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
 * project → none; naming another → refuse `marker_wrong_project`. v4.20.0
 * (F62): naming this project's own FORMER name → update that one line.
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
  if (first && (wasNamed(domain, project, first) || nameIsGone(domain, first))) {
    const at = text.indexOf(first);
    const nextText = text.slice(0, at) + line + text.slice(at + first.length);
    const bom = hasBom(cur.bytes) ? cur.bytes.subarray(0, 3) : Buffer.alloc(0);
    return { action: 'update', basis: cur.sha, diff: { before: first, after: line }, _next: Buffer.concat([bom, Buffer.from(nextText, 'utf8')]) };
  }
  return { action: 'refuse', reason: first ? 'marker_wrong_project' : 'unreadable_text', basis: cur.sha };
}

/** Execute the marker: create it, or rewrite the line of a renamed project (planMarker's `update`); any other marker is never rewritten. */
export function execMarker(item, ctx) {
  const there = item.action === 'update';
  return replaceFile(item, item._next, (cur) => ((cur.state !== 'missing') !== there ? { reason: 'config_changed' } : null), { ...ctx, newMode: 0o644 });
}
