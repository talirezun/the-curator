/**
 * src/brain/pull-seen.js — v4.20.0 (F58): what GitHub last said about the pull
 * requests of a project's tasks, as KEPT on this computer, and that answer laid
 * over the task board.
 *
 * NO NETWORK HERE, and no way to one: the MCP and the widget read this module.
 * The one module that asks is pull-check.js, and only for a person who looks.
 *
 *   · one file in the user-data folder (paths.js getPullRequestsPath), OUTSIDE
 *     domains/ and never synced; lost, it costs one more question;
 *   · it holds repository names, numbers, states, times, and the name of the
 *     branch a clashing pull request goes into. Never a token, never a title
 *     or a word GitHub or an agent wrote;
 *   · written only when an answer CHANGED, atomically, by pull-check.js only.
 *
 * The plan (SPEC.md) is never touched: "merged on GitHub" is a fact beside it.
 */
import { readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { getPullRequestsPath } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';
import { validMergeTime } from './spec.js';
import { readOpened, signOf, openedOn } from './pull-opened.js';

/** The answers. Only `merged` ever means merged; none of the last four says anything about the pull request. */
export const PULL_STATES = Object.freeze(['merged', 'open', 'closed', 'no-access', 'no-token', 'no-repo', 'unreachable']);
/** A clash is said for a day; renewing the same clash refreshes seenAt after an hour. */
export const CLASH_FOR_MS = 24 * 60 * 60 * 1000;
const CLASH_RENEW_MS = 60 * 60 * 1000;
const UNKNOWN_STATES = new Set(['unreachable', 'no-access', 'no-token']);
const HEAD_RE = /^[0-9a-f]{40,64}$/;
const KEY_RE = /^[a-z0-9][a-z0-9._-]{0,99}\/[a-z0-9][a-z0-9._-]{0,99}$/i;
const REPO_RE = /^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9._-]{1,100}$/i;
/** "owner/name", as GitHub allows it. Pure. */
export const isRepoName = (s) => typeof s === 'string' && REPO_RE.test(s) && !/\/\.{1,2}$/.test(s);
const BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/;
/** A target branch name safe to keep and show (1–100 chars, no spaces or markup). Pure. */
export const isBranchName = (s) => typeof s === 'string' && BRANCH_RE.test(s);
const NUMBER_RE = /^[1-9]\d{0,8}$/;
const MAX_PROJECTS = 200;
const isoOr = (v) => (typeof v === 'string' && v.length < 40 && Number.isFinite(Date.parse(v)) ? v : null);

/**
 * The number of a task's pull request, when it is one of THIS project's own
 * repository: "#12", "12", or that repository's own address. Anything else (an
 * address elsewhere, a number with other text in it) is null and never asked.
 * `repo` = "owner/name" or null (then only a bare number counts). Pure.
 */
export function pullNumberOf(value, repo) {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  const bare = /^#?([1-9]\d{0,8})$/.exec(s);
  if (bare) return Number(bare[1]);
  const m = /^https:\/\/github\.com\/([^/\s]+\/[^/\s]+)\/pull\/([1-9]\d{0,8})\/?$/i.exec(s);
  return m && typeof repo === 'string' && m[1].toLowerCase() === repo.toLowerCase() ? Number(m[2]) : null;
}

function factOf(f, now = Date.now()) {
  if (!f || typeof f !== 'object' || !PULL_STATES.includes(f.state) || !isoOr(f.seenAt)) return null;
  const mergedAt = f.state === 'merged' ? validMergeTime(f.mergedAt, now) : null;
  const clashFresh = f.state === 'open' && f.clash === true && !(now - Date.parse(f.seenAt) > CLASH_FOR_MS);
  return {
    state: f.state, seenAt: f.seenAt,
    ...(mergedAt ? { mergedAt } : {}),
    ...(f.state === 'closed' && isoOr(f.closedAt) ? { closedAt: f.closedAt } : {}),
    ...(clashFresh ? { clash: true, ...(isBranchName(f.base) ? { base: f.base } : {}) } : {}),
    ...(typeof f.head === 'string' && HEAD_RE.test(f.head) ? { head: f.head } : {}),   // its newest commit; for reviewAgainst() alone, never on a screen
  };
}

/** Map "domain/project" → { repo, pulls: Map number → { state, seenAt, mergedAt?, closedAt? } }. A missing or damaged file is empty. Never throws. */
export function readPulls(now = Date.now()) {
  const out = new Map();
  try {
    const j = JSON.parse(readFileSync(getPullRequestsPath(), 'utf8'));
    if (!j || j.v !== 1 || !j.projects || typeof j.projects !== 'object') return out;
    for (const [key, e] of Object.entries(j.projects).slice(0, MAX_PROJECTS)) {
      if (!KEY_RE.test(key) || !e || typeof e !== 'object' || !(e.repo === null || isRepoName(e.repo))) continue;
      const pulls = new Map();
      for (const [n, f] of Object.entries(e.pulls || {})) { const x = NUMBER_RE.test(n) ? factOf(f, now) : null; if (x) pulls.set(Number(n), x); }
      out.set(key, { repo: e.repo, pulls });
    }
  } catch { /* nothing kept */ }
  return out;
}

let _chain = Promise.resolve();
/**
 * Keep one project's answers (pull-check.js only). `facts`: Map number → fact
 * without `seenAt`; `known`: the numbers its board still names, the rest go. An
 * answer that says what is kept already changes nothing, not even the file.
 * → true when something changed.
 */
export function keepPulls(key, repo, facts, known, now = Date.now()) {
  const run = async () => {
    const all = readPulls(now);
    const was = all.get(key);
    const before = was && was.repo === repo ? was.pulls : new Map();
    const pulls = new Map([...before].filter(([n]) => known.has(n)));
    for (const [n, f] of facts) {
      const b = before.get(n);
      const keepHead = b && b.head && f && UNKNOWN_STATES.has(f.state) && !(typeof f.head === 'string' && HEAD_RE.test(f.head));
      const x = factOf({ ...f, ...(keepHead ? { head: b.head } : {}), seenAt: new Date(now).toISOString() }, now);
      if (x) {
        const same = b && b.state === x.state && b.mergedAt === x.mergedAt && b.closedAt === x.closedAt && b.head === x.head && b.clash === x.clash && b.base === x.base;
        const renewClash = same && x.clash === true && now - Date.parse(b.seenAt) > CLASH_RENEW_MS;
        pulls.set(n, same && !renewClash ? b : x);
      }
    }
    const plain = (p) => Object.fromEntries([...p].sort((a, b) => a[0] - b[0]));
    if (was && was.repo === repo && JSON.stringify(plain(was.pulls)) === JSON.stringify(plain(pulls))) return false;
    if (!was && !pulls.size) return false;
    all.delete(key);   // the newest project last: the oldest falls out at the cap
    if (pulls.size) all.set(key, { repo, pulls });
    const projects = Object.fromEntries([...all].slice(-MAX_PROJECTS).map(([k, e]) => [k, { repo: e.repo, pulls: plain(e.pulls) }]));
    const file = getPullRequestsPath();
    await mkdir(path.dirname(file), { recursive: true });
    await writeFileAtomic(file, JSON.stringify({ v: 1, projects }, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
    return true;
  };
  const p = _chain.then(run, run);
  _chain = p.catch(() => {});
  return p;
}

/** The kept answer about one task's pull request, or null. Pure. */
const factFor = (entry, t) => (entry ? entry.pulls.get(pullNumberOf(t.pr, entry.repo)) || null : null);

/**
 * An approval names the commit it was given for. When the pull request's newest
 * commit is another one, somebody pushed after it without a report, and the
 * approval does not cover what is there now. No commit, or no answer from
 * GitHub: nothing is known, and nothing changes. Pure.
 */
function reviewAgainst(t, head) {
  const r = t.reviewed;
  if (!head || !r || r.outdated || r.result !== 'approved' || !r.commit || head.startsWith(r.commit.toLowerCase())) return t;
  return { ...t, reviewed: { ...r, outdated: true } };
}

/**
 * THE ONE PLACE the kept answer meets the board (working-state.js
 * readTaskBoard()'s answer), so the page, Home and the widget count the same:
 *   · In review and merged on GitHub → Merged, `source: 'github'`, waits for nobody;
 *   · every other answer changes no state: it rides along as `github`.
 * A report or a plan that says something else than In review wins. Pure over `kept`.
 */
export function withPulls(tb, domain, project, kept = null, now = Date.now()) {
  if (!tb || !tb.board) return tb;
  const key = `${domain}/${project}`;
  const entry = (kept || readPulls(now)).get(key);
  const hasMerge = tb.board.tasks.some((t) => t.needsYou === 'merge');
  const opened = hasMerge ? readOpened().get(key) || null : null;
  if (!entry && !opened) return tb;
  const merged = new Set();
  let changed = false;
  let tasks = tb.board.tasks.map((t) => {
    const kept1 = entry && (t.state === 'in-review' || t.state === 'merged') ? factFor(entry, t) : null;
    const { head, ...f0 } = kept1 || {};
    const f = kept1 ? f0 : null;
    let next = t;
    if (f && !(t.state === 'merged' && f.state !== 'merged')) {
      next = reviewAgainst(t, head);
      const ghMerged = f.state === 'merged' ? validMergeTime(f.mergedAt, now) : null;
      const cleanF = f.state === 'merged'
        ? (ghMerged ? { ...f, mergedAt: ghMerged } : (({ mergedAt: _drop, ...rest }) => rest)(f))
        : f;
      if (next.state === 'merged') next = { ...next, github: cleanF, ...(ghMerged ? { since: Date.parse(ghMerged) } : {}) };
      else if (cleanF.state !== 'merged') next = { ...next, github: cleanF };
      else {
        merged.add(next.id);
        next = { ...next, github: cleanF, state: 'merged', source: 'github', since: ghMerged ? Date.parse(ghMerged) : null, needsYou: next.needsYou === 'merge' ? null : next.needsYou, ...('waitsFor' in next ? { waitsFor: null } : {}) };
      }
    }
    if (next.needsYou === 'merge' && opened) {
      const op = openedOn(next, signOf(next, head || null), opened.get(next.id), now);
      if (op.opened || op.openedNews) { next = { ...next, ...op }; changed = true; }
    }
    return next;
  });
  if (!entry && !changed) return tb;
  if (merged.size) tasks = tasks.map((t) => (Array.isArray(t.after) && t.after.some((id) => merged.has(id)) ? { ...t, after: t.after.filter((id) => !merged.has(id)) } : t));
  const counts = { ...tb.board.counts, 'in-review': tb.board.counts['in-review'] - merged.size, merged: tb.board.counts.merged + merged.size };
  const needs = new Set(tasks.filter((t) => t.needsYou).map((t) => t.id));
  const board = { ...tb.board, tasks, counts, needsYou: tb.board.needsYou.filter((id) => needs.has(id)) };
  return { ...tb, board, ...(tb.team ? { team: { ...tb.team, tasks, counts, needsYou: board.needsYou } } : {}) };
}

/**
 * For an agent's check-in (get_project_context): the tasks the plan still holds
 * In review whose pull request the app has seen merged. null when there is none,
 * so every other reply keeps its bytes. Reads the kept file; asks nothing.
 */
export function mergedOnGitHub(domain, project, tasks, now = Date.now()) {
  if (!Array.isArray(tasks) || !tasks.some((t) => t.state === 'in-review' && t.pr)) return null;
  const entry = readPulls(now).get(`${domain}/${project}`);
  const list = tasks.filter((t) => t.state === 'in-review').map((t) => ({ t, f: factFor(entry, t) })).filter((x) => x.f && x.f.state === 'merged')
    .map(({ t, f }) => ({ id: t.id, pr: `#${pullNumberOf(t.pr, entry.repo)}`, merged_at: validMergeTime(f.mergedAt, now), seen_at: f.seenAt }));
  if (!list.length) return null;
  return {
    note: 'Seen on GitHub by The Curator’s app at `seen_at`: these pull requests are merged, and the plan still says in-review. '
      + 'This is an observation, not a change of the plan: the agent that plans sets these tasks to merged with its next save_spec.',
    tasks: list,
  };
}
