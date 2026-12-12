/**
 * Setup installer — "Keep it on this computer only": ONE marked block
 * appended to a repository's `.git/info/exclude` (v4.17.0, contract §4.2,
 * owner decision 2026-12-12).
 *
 * WHAT IT IS FOR. In a team repository, a CLAUDE.md / AGENTS.md Setup CREATES
 * becomes visible to the team once it is committed. The person may keep it on
 * this computer only instead: its name (and `.curator-project`) go into the
 * repository's own, never-committed ignore file. The trade-off is said on
 * screen: the file then does not travel to the person's other computers.
 *
 * THE RULES (each one is a test in scripts/test-exclude-write.js)
 *   - WHERE: the path git itself names — `git rev-parse --git-path
 *     info/exclude`, argv only, cwd = the vetted project folder (worktrees
 *     share the common one). Its real path must be inside the real
 *     `git rev-parse --git-common-dir`, and never inside its `worktrees/`
 *     (a worktree's private folder) → else `exclude_outside_git`. Not a work
 *     tree → `not_a_git_repo`. The file itself a link → `symlink`.
 *   - WHAT: only names in EXCLUDE_NAMES, each one CREATED untracked in the
 *     SAME run (plus `.curator-project` when untracked). A tracked name can
 *     never be hidden (`tracked_cannot_hide`; `skip-worktree` is not used).
 *     The patterns are anchored to the work tree's top (`/<prefix><name>`),
 *     glob characters escaped.
 *   - HOW: one block, headed EXCLUDE_HEAD, APPENDED: every byte before it is
 *     the file's own (asserted on the CURRENT bytes immediately before the
 *     write). CRLF kept when the file uses it. Backup first, compare-and-swap
 *     (`exclude_changed`), atomic replace, read back — `replaceFile`.
 *   - UNDO: the run's copy is put back only while the file is byte-for-byte
 *     what this run wrote (so exactly our block goes, never another line);
 *     anything changed since → refused (`changed_since`). A file this run
 *     created is removed under the same rule.
 *   - git: READ-ONLY subcommands through `git-facts.js gitRead` (argv only,
 *     never fetch, GIT_OPTIONAL_LOCKS=0). Never `git add`, never a commit.
 *
 * Nothing here prints to stdout.
 */
import path from 'node:path';
import { gitRead as defaultGit } from '../git-facts.js';
import { ABSENT, P, decodeUtf8, hasBom, readExact, replaceFile } from './common.js';

export const EXCLUDE_HEAD = '# The Curator (Setup) — kept on this computer only';
/** The only names Setup may ever add to the exclude file. */
export const EXCLUDE_NAMES = Object.freeze(['CLAUDE.md', 'AGENTS.md', '.curator-project']);

const line = (r) => (r && r.code === 0 ? String(r.stdout || '').trim() : '');

/** Escape git's ignore-pattern specials in a literal path segment. */
export function escapePattern(rel) {
  return String(rel).replace(/[\\*?[\]!#]/g, (c) => `\\${c}`).replace(/ $/, '\\ ');
}

/** The pattern for `name` in a folder `prefix` below the work tree's top ('' or 'a/b/'). */
export function patternFor(prefix, name) {
  return `/${escapePattern(`${prefix || ''}${name}`)}`;
}

function insideReal(parent, child, platform) {
  const PP = platform === 'win32' ? path.win32 : path;
  const fold = (x) => (platform === 'win32' || platform === 'darwin' ? x.toLowerCase() : x);
  const rel = PP.relative(fold(parent), fold(child));
  return !!rel && !rel.startsWith('..') && !PP.isAbsolute(rel);
}

/** The real path of `p`, or of its nearest existing ancestor joined with the rest. */
function realOrNearest(p, io, PP) {
  let cur = p;
  const rest = [];
  for (let i = 0; i < 64; i++) {
    try { return PP.join(io.realpath(cur), ...rest.reverse()); } catch { /* go up */ }
    const up = PP.dirname(cur);
    if (up === cur) return null;
    rest.push(PP.basename(cur));
    cur = up;
  }
  return null;
}

/**
 * Where the exclude file is for `repo`, and which of `names` git tracks.
 * → {ok: true, file, commonDir, prefix, tracked: {name: bool}} | {ok: false, reason}.
 * `git(cwd, argv)` → {code, stdout} (git-facts.js `gitRead`, injectable). Never throws.
 */
export async function resolveExcludeTarget(repo, { names = [], io, platform = process.platform, git = defaultGit } = {}) {
  const PP = P(platform, repo);
  try {
    if (typeof repo !== 'string' || !PP.isAbsolute(repo)) return { ok: false, reason: 'not_a_git_repo' };
    const inside = await git(repo, ['rev-parse', '--is-inside-work-tree']);
    if (line(inside) !== 'true') return { ok: false, reason: 'not_a_git_repo' };
    const rawFile = line(await git(repo, ['rev-parse', '--git-path', 'info/exclude']));
    const rawCommon = line(await git(repo, ['rev-parse', '--git-common-dir']));
    if (!rawFile || !rawCommon || /[\r\n\0]/.test(rawFile + rawCommon)) return { ok: false, reason: 'exclude_outside_git' };
    const prefix = (await git(repo, ['rev-parse', '--show-prefix']));
    const pre = prefix && prefix.code === 0 ? String(prefix.stdout || '').replace(/\r?\n$/, '') : null;
    if (pre === null || /[\r\n\0]/.test(pre)) return { ok: false, reason: 'not_a_git_repo' };
    const file = PP.resolve(repo, rawFile);
    const common = PP.resolve(repo, rawCommon);
    let realCommon;
    try { realCommon = io.realpath(common); } catch { return { ok: false, reason: 'exclude_outside_git' }; }
    const realFile = realOrNearest(file, io, PP);
    if (!realFile || !insideReal(realCommon, realFile, platform)) return { ok: false, reason: 'exclude_outside_git' };
    // A linked worktree's own folder (<common>/worktrees/<name>/…) is never written.
    if (insideReal(PP.join(realCommon, 'worktrees'), realFile, platform) || PP.basename(realFile) !== 'exclude') return { ok: false, reason: 'exclude_outside_git' };
    const tracked = {};
    for (const n of names) {
      if (!EXCLUDE_NAMES.includes(n)) continue;
      tracked[n] = (await git(repo, ['ls-files', '--error-unmatch', '--', n])).code === 0;
    }
    return { ok: true, file, commonDir: common, prefix: pre, tracked };
  } catch {
    return { ok: false, reason: 'not_a_git_repo' };
  }
}

/**
 * Plan the append. `target` = resolveExcludeTarget's answer; `names` the
 * names to keep on this computer. Pure (reads through `io`).
 * → {action: 'add'|'none'|'refuse', reason?, basis, patterns, _next, _append, _oldLength}
 */
export function planExclude({ target, names, io, platform }) {
  if (!target || target.ok !== true) return { action: 'refuse', reason: (target && target.reason) || 'not_a_git_repo', basis: null };
  const list = [...new Set(Array.isArray(names) ? names : [])];
  if (!list.length || list.some((n) => !EXCLUDE_NAMES.includes(n))) return { action: 'refuse', reason: 'exclude_changed', basis: null };
  if (list.some((n) => target.tracked && target.tracked[n] === true)) return { action: 'refuse', reason: 'tracked_cannot_hide', basis: null };
  const cur = readExact(target.file, io, { platform, maxBytes: 1024 * 1024 });
  if (cur.state === 'cant-read') return { action: 'refuse', reason: cur.reason || 'unopenable', basis: cur.sha };
  const bytes = cur.state === 'ok' ? cur.bytes : Buffer.alloc(0);
  const text = decodeUtf8(hasBom(bytes) ? bytes.subarray(3) : bytes);
  if (text === null) return { action: 'refuse', reason: 'unreadable_text', basis: cur.sha };
  const patterns = list.map((n) => patternFor(target.prefix, n));
  const have = new Set(text.split(/\r?\n/).map((s) => s.trim()));
  if (patterns.every((p) => have.has(p))) return { action: 'none', basis: cur.sha, patterns };
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lead = text.length && !text.endsWith('\n') ? eol : '';
  const block = `${lead}${EXCLUDE_HEAD}${eol}${patterns.join(eol)}${eol}`;
  const append = Buffer.from(block, 'utf8');
  return {
    action: 'add', basis: cur.state === 'missing' ? ABSENT : cur.sha, patterns,
    diff: { before: null, after: `${EXCLUDE_HEAD}\n${patterns.join('\n')}` },
    _append: append, _oldLength: bytes.length, _next: Buffer.concat([bytes, append]),
  };
}

/**
 * Execute (the run's lock is held). Re-asks git where the file is and what is
 * tracked; every planned name must have been CREATED in this run
 * (`ctx.createdInRun`, a Set of names) — `.curator-project` may instead be an
 * existing untracked marker; then the shared write, append-only asserted.
 */
export async function execExclude(item, ctx) {
  const { io, platform } = ctx;
  const git = ctx.git || defaultGit;
  const names = item._names || [];
  const t = await resolveExcludeTarget(item._repo, { names, io, platform, git });
  if (!t.ok) return { outcome: 'refused', reason: t.reason };
  const PP = P(platform, t.file);
  if (PP.resolve(t.file) !== PP.resolve(item.file)) return { outcome: 'refused', reason: 'exclude_outside_git' };
  if (names.some((n) => t.tracked[n] === true)) return { outcome: 'refused', reason: 'tracked_cannot_hide' };
  const created = ctx.createdInRun instanceof Set ? ctx.createdInRun : new Set();
  for (const n of names) {
    if (created.has(n)) continue;
    if (n === '.curator-project' && t.tracked[n] === false) continue;
    return { outcome: 'refused', reason: 'exclude_changed' };
  }
  const r = replaceFile(item, item._next, (cur, next) => {
    const old = cur.state === 'ok' ? cur.bytes : Buffer.alloc(0);
    if (old.length !== item._oldLength) return { reason: 'exclude_changed' };
    if (next.length !== old.length + item._append.length) return { reason: 'exclude_changed' };
    if (!next.subarray(0, old.length).equals(old)) return { reason: 'exclude_changed' };
    if (!next.subarray(old.length).equals(item._append)) return { reason: 'exclude_changed' };
    return null;
  }, { ...ctx, newMode: 0o644 });
  if (r.outcome === 'refused' && (r.reason === 'config_changed' || r.reason === 'structure_changed')) return { ...r, reason: 'exclude_changed' };
  return r;
}
