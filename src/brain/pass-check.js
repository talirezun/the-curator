/**
 * src/brain/pass-check.js — v4.27.0 ("the pass"): ASK GITHUB where a project's
 * cloud tasks actually stand before telling a person they can close this computer.
 * Reached only from POST …/tasks/github, while a person looks at the project.
 *
 *   · GET only, through github-read-client.js, with the repository owner's read
 *     token. No write, no timer, no console output, no GitHub text or token in
 *     any answer, error or log;
 *   · FIRST RULE: an unknown, late, partial, malformed or refused answer is
 *     `state: 'unknown'`, NEVER `'checked'`;
 *   · one check at a time per project, PASS_PAUSE_MS between two unless pressed,
 *     and silence while pull-check.js's quiet window holds;
 *   · kept in memory only (at most 200 projects), aged by PASS_FRESH_MS.
 */
import * as ws from './working-state.js';
import { projectGitHub } from './orchestration-view.js';
import { readGitHubReadToken, createGitHubReadClient, READ_ERROR_CODES } from './github-read-client.js';
import { TIMEOUT_MS, quietNow, noteQuiet } from './pull-check.js';
import { readWorkersFile } from './workers-file.js';
import { parseIsoMs } from './workers.js';
import { loadLaneView } from './lane-read.js';
import { namesOf } from '../public/next/shared/agent-rows.js';

export const PASS_STATES = Object.freeze(['none', 'unknown', 'checked']);
export const PASS_PLACES = Object.freeze(['cloud', 'here', 'not-sent', 'not-taken', 'back']);
export const PASS_WHY = Object.freeze([
  'no-repo', 'no-token', 'no-right', 'refused', 'not-found',
  'limited', 'unreachable', 'late', 'partial', 'malformed', 'old', 'organisation',
]);

export const PASS_FRESH_MS = 10 * 60 * 1000;
/** Without a claim for so long, nobody took it: Claude is started by hand, Antigravity looks once an hour (docs/the-pass). */
export const NOT_TAKEN_MS = Object.freeze({ claude: 10 * 60 * 1000, antigravity: 75 * 60 * 1000, codex: 75 * 60 * 1000 });
/** Waiting this long for a check means nobody checked it (same three hours as docs/the-pass/desk.md's takeover rule). */
export const CHECK_LATE_MS = 3 * 60 * 60 * 1000;
export const DEADLINE_MS = 20000;
export const PASS_PAUSE_MS = 5000;
export const MAX_TASKS = 40;

const MAX_KEPT = 200;
const TASK_ID_RE = /^T-\d{3,9}$/;
const TASK_BRANCH_RE = /^task\/(T-\d{3,9})$/;
const CLAIM_BRANCH_RE = /^claim\/(T-\d{3,9})-([1-9]\d{0,8})$/;
const REPO_FULL_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
const BELL_CALL_RE = /^@[A-Za-z0-9][A-Za-z0-9-]{0,38} This check does not count/;
const COMMENT_Q_RE = /^c([1-9]\d{0,15})$/;
const COMMENT_CACHE_SETTLE_MS = 60 * 1000;
const DONE_STATES = new Set(['merged', 'done', 'canceled']);
const BUILDER_LAB = new Map([['pass-claude', 'claude'], ['pass-antigravity', 'antigravity'], ['pass-codex', 'codex']]);
const CHECKER_LAB = new Map([['pass-check-claude', 'claude'], ['pass-check-antigravity', 'antigravity'], ['pass-check-codex', 'codex']]);
/** A closed pull request may be stamped by another clock than this computer's. */
const CLOCK_SLACK_MS = 10 * 60 * 1000;

let _deps = null;
// "domain/project" → { answer, known: Map id → { pr, lab, at } still open there, again, lastChecked, at, repo, talk, look }
const _kept = new Map();
const _inFlight = new Map(); // "domain/project" → { run, pressed }

/** TEST-ONLY: { fetchImpl, readToken, now, deadlineMs, isSent }; null restores and forgets everything kept. */
export function __setPassCheckForTest(d) {
  _deps = d || null;
  _kept.clear();
  _inFlight.clear();
}

const nowMs = () => (_deps && typeof _deps.now === 'function' ? _deps.now() : Date.now());
const isoOrNull = (ms) => (typeof ms === 'number' && Number.isFinite(ms) ? new Date(ms).toISOString() : null);
const idNum = (id) => Number(String(id).slice(2)) || 0;

/** An open report that says: this went to the cloud on the person's request (workers.js: `pass`, `sent`), and was not asked back. Pure. */
export function isSentReport(w) {
  if (!w || typeof w !== 'object' || w.ended) return false;
  const has = (k) => (Object.hasOwn(w, k) ? w[k] : undefined);
  return has('where') === 'cloud' && has('pass') !== false && (has('pass') === true || typeof has('sent') === 'string');
}

const noneAnswer = () => ({ state: 'none', checkedAt: null, tasks: [], mainChanged: null });
const unknownAnswer = (why, lastChecked) => ({
  state: 'unknown',
  why,
  checkedAt: lastChecked || null,
  tasks: [],
  mainChanged: null,
});
const checkedAnswer = (checkedAt, tasks, mainChanged) => ({
  state: 'checked',
  checkedAt,
  tasks,
  mainChanged,
});

function labOf(labels) {
  const builders = labels.filter((l) => BUILDER_LAB.has(l));
  if (builders.length === 1) return BUILDER_LAB.get(builders[0]);
  if (builders.length > 1) return null;
  const checkers = labels.filter((l) => CHECKER_LAB.has(l));
  return checkers.length === 1 ? CHECKER_LAB.get(checkers[0]) : null;
}

function boardSinceIso(t) {
  if (!t) return null;
  if (typeof t.since === 'number' && Number.isFinite(t.since)) return new Date(t.since).toISOString();
  if (typeof t.since === 'string' && Number.isFinite(Date.parse(t.since))) return new Date(t.since).toISOString();
  return null;
}

function isOnThis(boardTask, machine) {
  if (!boardTask || typeof boardTask.by !== 'string' || !machine) return true;
  const slash = boardTask.by.lastIndexOf('/');
  if (slash < 0) return true;
  const byMachine = boardTask.by.slice(slash + 1);
  return !byMachine || byMachine === machine;
}

/** True only when a comment comes from the repository owner's own account (agents write under it). Pure. */
function actsForOwner(comment, ownerLow) {
  return Boolean(ownerLow && comment && comment.association === 'OWNER'
    && typeof comment.author === 'string' && comment.author.toLowerCase() === ownerLow);
}

/**
 * PURE: decide whether task `id` waits for the owner's answer from its labels,
 * comment openings (null when comments could not be read), and repository owner
 * login. Newer = higher comment id, never clock.
 * The label `pass-me` IS the question; without it (or with `pass-answered`) the
 * answer is null. Only comments from `actsForOwner` (plus the bell's own call
 * from `github-actions[bot]`) count. When the newest call begins
 * `Order does not match (T-NNN)`, returns `{ since, q, order: true }` even if a
 * newer Answer stands there.
 * → null or `{ since: ISO|null, q: string, order?: true }`.
 */
export function askOf(id, { labels = [], comments = null, owner = null } = {}) {
  const labelSet = new Set(Array.isArray(labels) ? labels : []);
  if (!labelSet.has('pass-me') || labelSet.has('pass-answered')) return null;
  if (!Array.isArray(comments)) return { since: null, q: '' };

  const orderPrefix = `Order does not match (${id})`;
  const callPrefixes = [`Question (${id})`, `Stands still (${id})`, orderPrefix];
  const ownerLow = typeof owner === 'string' && owner ? owner.toLowerCase() : null;

  let call = null;
  let answer = null;
  for (const c of comments) {
    if (!c || typeof c !== 'object' || !Number.isInteger(c.id)) continue;
    const opening = typeof c.opening === 'string' ? c.opening : '';
    if (BELL_CALL_RE.test(opening)) {
      if (c.author === 'github-actions[bot]' && (!call || c.id > call.id)) call = c;
      continue;
    }
    if (!actsForOwner(c, ownerLow)) continue;
    if (callPrefixes.some((p) => opening.startsWith(p))) {
      if (!call || c.id > call.id) call = c;
    // As the bell reads it (ring.yml: GitHub's startsWith does not tell capitals from small letters): "answer: yes" counts.
    } else if (opening.slice(0, 7).toLowerCase() === 'answer:') {
      if (!answer || c.id > answer.id) answer = c;
    }
  }

  if (call) {
    if (typeof call.opening === 'string' && call.opening.startsWith(orderPrefix)) {
      return { since: typeof call.at === 'string' ? call.at : null, q: `c${call.id}`, order: true };
    }
    if (answer && answer.id > call.id) return null;
    return { since: typeof call.at === 'string' ? call.at : null, q: `c${call.id}` };
  }
  return answer ? null : { since: null, q: '' };
}

/** STOP: the lowest open pull request of the repository's own that carries `pass-stop` (docs/the-pass: a pull request, never an issue), or null. Pure. */
function stopPullOf(pulls) {
  const on = pulls.filter((p) => p && p.sameRepo === true && Array.isArray(p.labels) && p.labels.includes('pass-stop')).map((p) => p.number);
  return on.length ? Math.min(...on) : null;
}

/**
 * PURE: judge where each task stands from GitHub facts, comment openings
 * (`talk`: Map id → { comments|null }), repository `owner`, local sent reports,
 * previously known cloud ids, and the local task board.
 * → `{ ok: false, why: 'partial' }` or `{ ok: true, tasks, leaveAt, asks, stuck, stopPr }`.
 */
export function placeTasks(f) {
  const pulls = Array.isArray(f && f.pulls) ? f.pulls : [];
  const taskRefs = Array.isArray(f && f.taskRefs) ? f.taskRefs : [];
  const claimRefs = Array.isArray(f && f.claimRefs) ? f.claimRefs : [];
  const orders = f && f.orders instanceof Map ? f.orders : new Map();
  const creations = f && f.creations instanceof Map ? f.creations : new Map();
  const talk = f && f.talk instanceof Map ? f.talk : null;
  const owner = f && typeof f.owner === 'string' && f.owner ? f.owner : null;
  const closed = Array.isArray(f && f.closed) ? f.closed : null;
  const closedComplete = Boolean(f && f.closedComplete);
  const sent = f && f.sent instanceof Map ? f.sent : new Map();
  const known = new Set(f && f.known ? f.known.keys() : []);
  const told = f && f.told instanceof Set ? f.told : new Set();   // tasks an open report here places in the cloud, sent with the button or not
  const board = Array.isArray(f && f.board) ? f.board : [];
  const machine = f && typeof f.machine === 'string' && f.machine ? f.machine : null;
  const now = f && typeof f.now === 'number' ? f.now : Date.now();

  const taskRefSet = new Set();
  for (const r of taskRefs) {
    const m = r && typeof r.name === 'string' ? TASK_BRANCH_RE.exec(r.name) : null;
    if (m) taskRefSet.add(m[1]);
  }

  const highestClaimById = new Map();
  for (const r of claimRefs) {
    const m = r && typeof r.name === 'string' ? CLAIM_BRANCH_RE.exec(r.name) : null;
    if (!m) continue;
    const id = m[1];
    const k = Number(m[2]);
    const prev = highestClaimById.get(id);
    if (!prev || k > prev.k) highestClaimById.set(id, { k, name: r.name });
  }

  const stopPr = stopPullOf(pulls);
  const stopped = stopPr !== null;

  // Group own open pulls by task id.
  const openById = new Map();
  for (const p of pulls) {
    if (!p || p.sameRepo !== true || typeof p.branch !== 'string') continue;
    const m = TASK_BRANCH_RE.exec(p.branch);
    if (!m) continue;
    const id = m[1];
    let list = openById.get(id);
    if (!list) { list = []; openById.set(id, list); }
    list.push(p);
  }

  const rowsById = new Map();
  const asksById = new Map();
  const stuck = new Map();
  const pullCreatedMsById = new Map();

  for (const [id, list] of openById) {
    let primary = list[0];
    const labelSet = new Set();
    let maxUpdatedMs = -Infinity;
    for (const p of list) {
      if (p.number < primary.number) primary = p;
      for (const l of Array.isArray(p.labels) ? p.labels : []) labelSet.add(l);
      const uMs = Date.parse(p.updatedAt || '');
      if (Number.isFinite(uMs) && uMs > maxUpdatedMs) maxUpdatedMs = uMs;
    }
    const labels = [...labelSet];
    const hasPassLabel = labels.some((l) => l.startsWith('pass-'));
    const hasOrder = orders.get(id) === true;
    const inSent = sent.has(id);
    const inKnown = known.has(id);

    // 1. Not a pass task at all.
    if (!hasPassLabel && !hasOrder && !inSent && !inKnown) continue;

    const builders = labels.filter((l) => BUILDER_LAB.has(l));
    const checkers = labels.filter((l) => CHECKER_LAB.has(l));
    const lab = labOf(labels);
    const highestClaim = highestClaimById.get(id) || null;
    // Given up, answered or sent back: it waits for a NEW claim, which takes these labels off (docs/the-pass/desk.md, b).
    const freed = ['pass-moved', 'pass-answered', 'pass-changes'].some((l) => labelSet.has(l));
    const createdMs = Date.parse(primary.createdAt || '');
    // A label is the sender's own word; a claim is the agent's. Taken: since the claim, or not known. Else: since it was sent.
    const sentAt = !freed && Number.isFinite(sent.get(id)) ? sent.get(id) : null;
    // A claim made before this sending belongs to an earlier round: no agent may claim again without `pass-moved`
    // (desk.md, b), so nobody has it. Two clocks: only a claim clearly older counts as old.
    const claimMs = highestClaim ? creations.get(highestClaim.name) : null;
    const oldClaim = Number.isFinite(claimMs) && sentAt !== null && claimMs < sentAt - CLOCK_SLACK_MS;
    const taken = Boolean(highestClaim) && !freed && !oldClaim;
    const since = isoOrNull(taken ? creations.get(highestClaim.name) : sentAt ?? createdMs);
    // Who is waited for: with a check label on, the lab that checks (it may be the builder's own, in a fresh session), else the builder.
    const waitMs = Math.min(...(checkers.length ? checkers.map((l) => CHECKER_LAB.get(l)) : builders.map((l) => BUILDER_LAB.get(l))).map((x) => NOT_TAKEN_MS[x]));
    const pr = primary.number;
    const ask = askOf(id, {
      labels,
      comments: talk ? (talk.get(id)?.comments ?? null) : null,
      owner,
    });

    if (Number.isFinite(createdMs)) pullCreatedMsById.set(id, createdMs);

    let row;
    if (labelSet.has('pass-here')) {
      row = { id, place: 'here', lab, since, pr };
    } else if (labelSet.has('pass-checked') && !labelSet.has('pass-changes') && !labelSet.has('pass-moved')) {
      row = { id, place: 'back', lab, since, pr, merged: false };
    } else if (!taskRefSet.has(id) || !hasOrder) {
      row = { id, place: 'not-sent', lab, since, pr };
    } else if (builders.length === 0 && checkers.length === 0) {
      row = { id, place: 'not-sent', lab, since, pr };
    } else if (ask && ask.order === true) {
      // Said before the STOP: taking the label `pass-stop` off does not mend a changed order, and an open question stays open.
      row = { id, place: 'not-taken', lab, since, pr, order: true, ...(stopped ? { stopped: true } : {}) };
      stuck.set(id, { what: 'order', pr });
    } else if (stopped && !ask) {
      row = { id, place: 'not-taken', lab, since, pr, stopped: true };
    } else if (!taken && !ask && now - (sentAt ?? maxUpdatedMs) > waitMs) {
      row = { id, place: 'not-taken', lab, since, pr };
    } else {
      const awaitsCheck = checkers.length > 0 || list.every((p) => p.draft !== true);
      const unchecked = taken && !ask && awaitsCheck && Number.isFinite(maxUpdatedMs) && now - maxUpdatedMs > CHECK_LATE_MS;
      row = { id, place: 'cloud', lab, since, pr, taken, ...(ask ? { asks: true } : {}), ...(stopped ? { stopped: true } : {}), ...(unchecked ? { unchecked: true } : {}) };
      if (ask) asksById.set(id, { since: ask.since, q: ask.q, pr });
      if (unchecked) stuck.set(id, { what: 'unchecked', pr });
    }
    rowsById.set(id, row);
  }

  // Sent or known ids without an own open pull → look in closed pulls.
  const missingOpenIds = new Set();
  for (const id of sent.keys()) if (!openById.has(id)) missingOpenIds.add(id);
  for (const id of known) if (!openById.has(id)) missingOpenIds.add(id);

  // The list is newest change first: a pull request that was open at `since` and is not in it is in no later page either
  // when the page reaches back before `since`.
  const closedOldest = closed ? Math.min(...closed.filter((p) => p && !p.asked).map((p) => Date.parse((p && p.updatedAt) || '')).filter(Number.isFinite)) : Infinity;
  const reachesBack = (since) => Number.isFinite(since) && closedOldest < since - CLOCK_SLACK_MS;

  for (const id of missingOpenIds) {
    let hit = null;
    if (closed) {
      let bestUpd = -Infinity;
      for (const p of closed) {
        if (!p || p.sameRepo !== true || p.branch !== `task/${id}`) continue;
        const uMs = Date.parse(p.updatedAt || '');
        if (!hit || (Number.isFinite(uMs) && uMs > bestUpd)) {
          hit = p;
          bestUpd = Number.isFinite(uMs) ? uMs : bestUpd;
        }
      }
    }
    if (hit) {
      const merged = Boolean(hit.merged);
      const since = (merged && hit.mergedAt) ? hit.mergedAt : (hit.updatedAt || null);
      const createdMs = Date.parse(hit.createdAt || '');
      if (Number.isFinite(createdMs)) pullCreatedMsById.set(id, createdMs);
      rowsById.set(id, {
        id,
        place: 'back',
        lab: labOf(Array.isArray(hit.labels) ? hit.labels : []),
        since,
        pr: hit.number,
        merged,
        ...(merged ? {} : { closed: true }),
      });
    } else if (known.has(id) || !closed || !(closedComplete || reachesBack(sent.get(id)))) {
      // Seen open before and in neither list now, or the list was too long to be sure.
      return { ok: false, why: 'partial' };
    } else {
      rowsById.set(id, { id, place: 'not-sent', lab: null, since: isoOrNull(sent.get(id)), pr: null });
    }
  }

  // Task branch with an order, no own open pull, not handled above → 'not-sent'.
  for (const id of taskRefSet) {
    if (rowsById.has(id) || openById.has(id)) continue;
    if (orders.get(id) === true) {
      rowsById.set(id, { id, place: 'not-sent', lab: null, since: null, pr: null });
    }
  }

  // Board tasks in-progress with no row yet → 'here'; every 'here' row gets onThis.
  const boardById = new Map();
  for (const t of board) {
    if (t && typeof t.id === 'string') boardById.set(t.id, t);
  }
  for (const t of board) {
    if (!t || typeof t.id !== 'string' || t.state !== 'in-progress') continue;
    const row = rowsById.get(t.id);
    // In progress by the plan, hung on GitHub, and no report here places it in the cloud: another project of the same
    // repository with the same number, or a label nobody told of. Work that may run here is never said to be away.
    if (row && (row.place === 'cloud' || row.place === 'not-taken') && !sent.has(t.id) && !told.has(t.id)) {
      rowsById.set(t.id, { id: t.id, place: 'here', lab: row.lab, since: boardSinceIso(t), pr: row.pr });
      asksById.delete(t.id);
      stuck.delete(t.id);
    } else if (!row) {
      rowsById.set(t.id, { id: t.id, place: 'here', lab: null, since: boardSinceIso(t), pr: null });
    }
  }
  for (const row of rowsById.values()) {
    if (row.place === 'here') row.onThis = isOnThis(boardById.get(row.id), machine);
  }

  const tasks = [...rowsById.values()].sort((a, b) => idNum(a.id) - idNum(b.id) || a.id.localeCompare(b.id));
  if (tasks.length > MAX_TASKS) return { ok: false, why: 'partial' };

  // When they were sent: as reported, else since the pull requests of what is still out, else of what is back.
  const earliest = (list) => list.reduce((min, s) => (Number.isFinite(s) && (min === null || s < min) ? s : min), null);
  const createdOf = (places) => earliest(tasks.filter((t) => places.includes(t.place)).map((t) => pullCreatedMsById.get(t.id)));
  const leaveAt = earliest(tasks.filter((t) => t.place !== 'here').map((t) => sent.get(t.id)))
    ?? createdOf(['cloud', 'not-taken', 'not-sent']) ?? createdOf(['back']);

  return { ok: true, tasks, leaveAt, asks: asksById, stuck, stopPr };
}

/** Run `fn` over `items` with at most `limit` in flight at once. */
async function mapPool(items, limit, fn) {
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const cur = items[idx++];
      await fn(cur);
    }
  });
  await Promise.all(workers);
}

/**
 * What this computer knows without asking: who was reported sent, and is there a reason to ask at all. No network.
 * `payload` = tasksPayload()'s answer when the caller has it, so the page's 30 s read reads nothing twice.
 * `doubt`: something here could not be read, so no answer may be `checked`.
 */
async function signalOf(domain, project, { pressed = false, payload = null, readWorkers = readWorkersFile } = {}) {
  if (typeof domain !== 'string' || !domain || domain.toLowerCase().startsWith('shared-')) return { skip: true };
  let agents; let board; let doubt = false;
  if (payload) {
    if (payload.team) return { skip: true };
    const o = payload.orchestration || {};
    agents = [...(o.agents || payload.agents || []).flatMap(namesOf), ...(o.notUsed || payload.notUsed || [])];
    board = (payload.tasks || []).map((t) => ({ id: t.id, state: t.state, by: t.byAgent, since: t.since }));
    doubt = !!payload.error || !!(payload.spec && payload.spec.error);
  } else {
    const tb = await ws.readTaskBoard(domain, project);
    if (tb.team) return { skip: true };
    agents = tb.agents.map((a) => a.agent);
    board = tb.board ? tb.board.tasks : [];
    doubt = !!tb.orch.error || (tb.orch.on && !tb.board && !!tb.spec);
  }
  const had = _kept.get(`${domain}/${project}`);
  const sent = new Map();
  const told = new Set();
  let cloud = false;
  const pairs = [...new Set(agents)].map((a) => String(a || '').split('/')).filter((x) => x.length === 2 && x[0] && x[1]);
  let view = null;
  if (pairs.length) { try { view = await loadLaneView(); } catch { view = null; } }
  await Promise.all(pairs.map(async ([scope, machine]) => {
    let res = null;
    try { res = await readWorkers(domain, { project, scope, machine, view }); } catch { res = null; }
    if (!res || res.ok !== true || res.newer || res.unreadable || res.damaged || (res.present && !res.file)) { doubt = true; return; }
    for (const w of (res.file && res.file.workers) || []) {
      if (!w || w.ended || typeof w.task !== 'string' || !TASK_ID_RE.test(w.task)) continue;
      if (_deps && _deps.isSent ? _deps.isSent(w) : isSentReport(w)) {
        const at = parseIsoMs(w.sent) ?? parseIsoMs(w.started);
        if (!sent.has(w.task) || (at !== null && at < sent.get(w.task))) sent.set(w.task, at);
      }
      if (w.where === 'cloud') { cloud = true; told.add(w.task); }
    }
  }));
  const known = new Map(had ? had.known : []);
  return { skip: false, board, doubt, sent, told, known, signal: Boolean(sent.size || cloud || known.size || (had && had.again) || pressed) };
}

function remember(key, entry) {
  _kept.delete(key);
  _kept.set(key, entry);
  if (_kept.size > MAX_KEPT) _kept.delete(_kept.keys().next().value);
}

function whyOfError(err, timedOut) {
  if (timedOut || (err && err.code === 'PASS_LATE')) return 'late';
  if (noteQuiet(err) || (err && err.code === READ_ERROR_CODES.RATE_LIMIT)) return 'limited';
  const code = err && err.code;
  if (err && err.needs) return 'no-right';
  if (code === READ_ERROR_CODES.UNAUTHORISED) return 'refused';
  if (code === READ_ERROR_CODES.NOT_FOUND) return 'not-found';
  if (code === READ_ERROR_CODES.MALFORMED || code === READ_ERROR_CODES.TOO_LARGE) return 'malformed';
  return 'unreachable';
}

/**
 * Ask GitHub where this project's cloud tasks stand and keep the answer in memory.
 * Never throws for GitHub's sake.
 */
export async function checkPass(domain, project, { pressed = false } = {}) {
  const key = `${domain}/${project}`;
  const out = _inFlight.get(key);
  // A press is newer than the look that is out: that one may not know of it.
  if (out && (out.pressed || !pressed)) return out.run;
  if (out) { await out.run; return checkPass(domain, project, { pressed }); }
  if (!pressed) {
    const had = _kept.get(key);
    const t = nowMs();
    if (had && t >= had.at && t - had.at < PASS_PAUSE_MS) return had.answer;
  }

  const p = runCheckPass(domain, project, { pressed }).catch(() => {
    const had = _kept.get(key);
    const ans = unknownAnswer('unreachable', had ? had.lastChecked : null);
    remember(key, { known: new Map(), again: false, lastChecked: null, repo: null, talk: new Map(), look: null, ...had, answer: ans, at: nowMs() });
    return ans;
  }).finally(() => { _inFlight.delete(key); });
  _inFlight.set(key, { run: p, pressed });
  return p;
}

async function runCheckPass(domain, project, { pressed = false } = {}) {
  const key = `${domain}/${project}`;
  const had = _kept.get(key);
  const lastChecked = had ? had.lastChecked : null;
  let settled = false;
  let sig = null;
  const keepUnknown = (why, repo) => {
    const ans = unknownAnswer(why, lastChecked);
    const diffRepo = Boolean(had && had.repo && repo && had.repo.toLowerCase() !== repo.toLowerCase());
    if (!settled) {
      remember(key, {
        answer: ans,
        known: sig ? sig.known : had ? had.known : new Map(),
        again: !!(had && had.again),
        lastChecked,
        at: nowMs(),
        repo: repo ?? (had ? had.repo : null),
        talk: diffRepo ? new Map() : (had && had.talk instanceof Map ? had.talk : new Map()),
        look: diffRepo ? null : (had && had.look ? had.look : null),
      });
    }
    return ans;
  };
  const keepNone = (repo) => {
    const ans = noneAnswer();
    if (!settled) remember(key, { answer: ans, known: new Map(), again: false, lastChecked: null, at: nowMs(), repo: repo ?? null, talk: new Map(), look: null });
    return ans;
  };

  sig = await signalOf(domain, project, { pressed });
  if (sig.skip || !sig.signal) return keepNone(null);

  const { repo, tokenSource } = await projectGitHub(domain, project);
  if (!repo) return keepUnknown('no-repo', null);
  // Another repository than last time: what was seen in the old one says nothing here.
  const sameRepo = !(had && had.repo && had.repo.toLowerCase() !== repo.toLowerCase());
  if (!sameRepo) sig.known.clear();
  const prevTalk = sameRepo && had && had.talk instanceof Map ? had.talk : new Map();

  const [owner, repoName] = repo.split('/');
  const token = _deps && _deps.readToken ? _deps.readToken(tokenSource, owner) : readGitHubReadToken(tokenSource, owner);
  if (!token || !token.ok) return keepUnknown('no-token', repo);
  if (quietNow()) return keepUnknown('limited', repo);

  const limitMs = _deps && typeof _deps.deadlineMs === 'number' ? _deps.deadlineMs : DEADLINE_MS;
  const deadlineCtrl = new AbortController();
  const ends = [];
  let timedOut = false;
  let deadlineTimer = null;
  const deadlinePromise = new Promise((_, reject) => {
    deadlineTimer = setTimeout(() => {
      timedOut = true;
      deadlineCtrl.abort();
      reject(Object.assign(new Error('deadline'), { code: 'PASS_LATE' }));
    }, limitMs);
    if (deadlineTimer.unref) deadlineTimer.unref();
  });

  const go = (_deps && _deps.fetchImpl) || globalThis.fetch;
  const client = createGitHubReadClient({
    token: token.token,
    tokenSource,
    attempts: 1,
    fetchImpl: (url, init) => {
      if (timedOut || deadlineCtrl.signal.aborted) {
        return Promise.reject(Object.assign(new Error('deadline'), { code: 'PASS_LATE' }));
      }
      // One request ends after TIMEOUT_MS, and all of them at the deadline.
      const one = new AbortController();
      const end = () => one.abort();
      ends.push(setTimeout(end, TIMEOUT_MS));
      deadlineCtrl.signal.addEventListener('abort', end, { once: true });
      return go(url, { ...init, signal: one.signal });
    },
  });

  let lost = false;
  const work = (async () => {
    // 4. Task branches: one request when there are none and no sent/known ids.
    const taskRes = await client.getMatchingRefs(owner, repoName, 'heads/task/');
    if (!taskRes.complete) return keepUnknown('partial', repo);
    const taskRefs = taskRes.refs.filter((r) => TASK_BRANCH_RE.test(r.name));
    if (taskRefs.length === 0 && sig.sent.size === 0 && sig.known.size === 0) return keepNone(repo);

    // 5. Open pulls + claim branches together.
    const [openRes, claimRes] = await Promise.all([
      client.listPulls(owner, repoName, { state: 'open', maxPages: 5 }),
      client.getMatchingRefs(owner, repoName, 'heads/claim/'),
    ]);
    if (!openRes.complete || !claimRes.complete) return keepUnknown('partial', repo);
    if (openRes.pulls.some((p) => p && p.organisation === true)) return keepUnknown('organisation', repo);

    // 6. Order files on matching task branches (at most 4 in flight).
    const ownOpenById = new Map();
    for (const p of openRes.pulls) {
      if (!p.sameRepo || typeof p.branch !== 'string') continue;
      const m = TASK_BRANCH_RE.exec(p.branch);
      if (!m) continue;
      let list = ownOpenById.get(m[1]);
      if (!list) { list = []; ownOpenById.set(m[1], list); }
      list.push(p);
    }
    const orderTargets = [];
    for (const r of taskRefs) {
      const m = TASK_BRANCH_RE.exec(r.name);
      if (!m) continue;
      const id = m[1];
      const list = ownOpenById.get(id) || [];
      const hasPassLabel = list.some((p) => p.labels.some((l) => l.startsWith('pass-')));
      if (!hasPassLabel && !sig.sent.has(id) && !sig.known.has(id) && list.length > 0) continue;
      let ref = r.sha;
      if (list.length > 0) {
        let primary = list[0];
        for (const p of list) if (p.number < primary.number) primary = p;
        ref = primary.head;
      }
      orderTargets.push({ id, ref });
    }
    if (orderTargets.length > MAX_TASKS) return keepUnknown('partial', repo);

    const orders = new Map();
    await mapPool(orderTargets, 4, async ({ id, ref }) => {
      const res = await client.getContent(owner, repoName, `.curator/tickets/${id}.md`, ref);
      if (res === null) { orders.set(id, false); return; }
      const headText = res.buf.toString('utf8').slice(0, 2000);
      orders.set(id, new RegExp(`^# ${id}(?: |\\r?$)`, 'm').test(headText));
    });

    // 7. What was open at the last look and is not now: asked by its number, so no list can be too long for it. One
    // that is still open, or gone, leaves this answer unknown and is not looked for again.
    const ended = [];
    await mapPool([...sig.known].filter(([id]) => !ownOpenById.has(id)), 4, async ([id, k]) => {
      const p = await client.getPull(owner, repoName, k.pr).catch((err) => { if (err.code === READ_ERROR_CODES.NOT_FOUND) return null; throw err; });
      if (!p || p.state !== 'closed') { sig.known.delete(id); lost = true; return; }
      ended.push({ number: k.pr, sameRepo: true, branch: `task/${id}`, merged: p.merged, mergedAt: p.mergedAt, updatedAt: p.mergedAt || p.closedAt, createdAt: k.at, asked: true, labels: k.lab ? ['pass-' + k.lab] : [] });
    });
    if (lost) return keepUnknown('partial', repo);
    // And reported sent, but never seen there: the newest closed ones.
    let closed = null;
    let closedComplete = false;
    const needClosed = [...sig.sent.keys()].some((id) => !ownOpenById.has(id) && !sig.known.has(id));
    if (needClosed) {
      const closedRes = await client.listPulls(owner, repoName, { state: 'closed', maxPages: 1 });
      closed = closedRes.pulls;
      closedComplete = closedRes.complete;
    }
    if (ended.length) closed = [...ended, ...(closed || [])];

    // 8. Claim branch creations (incomplete is fine; errors still fail the check).
    const creations = new Map();
    if (claimRes.refs.some((r) => CLAIM_BRANCH_RE.test(r.name))) {
      const actRes = await client.listActivity(owner, repoName, { type: 'branch_creation', maxPages: 1 });
      for (const item of actRes.items) {
        if (!creations.has(item.name)) creations.set(item.name, item.at);
      }
    }

    // 8b. Comment openings on open pass PRs with `pass-me` (skipped on pass-here / pass-checked). Also while `pass-stop` is on:
    // a changed order or an open question is the truer reason.
    const talk = new Map();
    const nextTalk = new Map();
    const commentTargets = [];
    for (const [id, list] of ownOpenById) {
      let primary = list[0];
      const labelSet = new Set();
      for (const p of list) {
        if (p.number < primary.number) primary = p;
        for (const l of p.labels) labelSet.add(l);
      }
      if (!labelSet.has('pass-me') || labelSet.has('pass-here') || labelSet.has('pass-checked')) continue;
      commentTargets.push({ id, primary });
    }
    await mapPool(commentTargets, 4, async ({ id, primary }) => {
      const cached = prevTalk.get(primary.number);
      const updMs = Date.parse(primary.updatedAt || '');
      if (cached && cached.updatedAt === primary.updatedAt && Number.isFinite(updMs) && cached.at - updMs > COMMENT_CACHE_SETTLE_MS) {
        nextTalk.set(primary.number, cached);
        talk.set(id, { comments: cached.comments });
        return;
      }
      let res;
      try {
        res = await client.listComments(owner, repoName, primary.number);
      } catch (err) {
        // A 403 (not rate limit) or 404 on comments alone means "comments not known": the label decides.
        if (err && (err.code === READ_ERROR_CODES.NOT_FOUND
          || (err.code === READ_ERROR_CODES.UNAUTHORISED && err.status === 403 && !err.limited))) {
          talk.set(id, { comments: null });
          return;
        }
        throw err;
      }
      // Longer than this client reads: the newest is not known, so here too the label decides.
      if (!res.complete) { talk.set(id, { comments: null }); return; }
      nextTalk.set(primary.number, { updatedAt: primary.updatedAt, at: nowMs(), comments: res.comments });
      talk.set(id, { comments: res.comments });
    });

    // 9. What this computer knows, read again: a task begun or reported sent while GitHub was asked counts.
    const later = await signalOf(domain, project, { pressed });
    if (later.skip) return keepNone(repo);
    if (later.doubt || [...later.sent].some(([id, at]) => sig.sent.get(id) !== at)) return keepUnknown('partial', repo);
    const board = later.board;
    let machine = null;
    try { machine = ws.machineId(); } catch { machine = null; }

    const placed = placeTasks({
      pulls: openRes.pulls,
      taskRefs,
      claimRefs: claimRes.refs,
      orders,
      creations,
      talk,
      owner,
      closed,
      closedComplete,
      sent: sig.sent,
      told: later.told,
      known: sig.known,
      board,
      machine,
      now: nowMs(),
    });
    if (!placed.ok) return keepUnknown(placed.why, repo);

    const hasNonBoard = placed.tasks.some((t) => !(t.place === 'here' && t.pr === null));
    if (!hasNonBoard && sig.sent.size === 0 && sig.known.size === 0) return keepNone(repo);

    // 10. Has the default branch changed since leaveAt?
    let mainChanged = null;   // nothing was sent, as far as anybody can tell: not known
    if (placed.leaveAt !== null) {
      let defaultBranch = null;
      for (const p of openRes.pulls) if (p.defaultBranch) { defaultBranch = p.defaultBranch; break; }
      if (!defaultBranch && Array.isArray(closed)) {
        for (const p of closed) if (p.defaultBranch) { defaultBranch = p.defaultBranch; break; }
      }
      if (!defaultBranch) defaultBranch = (await client.getRepo(owner, repoName)).defaultBranch;
      const mainAct = await client.listActivity(owner, repoName, { ref: defaultBranch, untilMs: placed.leaveAt, maxPages: 3 });
      mainChanged = mainAct.items.some((i) => i.name === defaultBranch && i.at >= placed.leaveAt && (i.type === 'push' || i.type === 'force_push'));
      if (!mainChanged && !mainAct.complete) return keepUnknown('partial', repo);
    }

    const checkedMs = nowMs();
    const checkedAt = new Date(checkedMs).toISOString();
    const ans = checkedAnswer(checkedAt, placed.tasks, mainChanged);
    // Still open on GitHub: asked about again, whoever reports what. `again` keeps a task that was not sent in sight.
    const nextKnown = new Map(placed.tasks.filter((t) => t.pr !== null && t.merged !== true && t.closed !== true).map((t) => [t.id, { pr: t.pr, lab: t.lab, at: openRes.pulls.find((p) => p.number === t.pr).createdAt }]));
    const again = placed.tasks.some((t) => t.place === 'not-sent');
    const look = {
      at: checkedMs,
      repo,
      ids: new Set(placed.tasks.map((t) => t.id)),
      asks: placed.asks,
      stuck: placed.stuck,
      stop: placed.stopPr === null ? null : { pr: placed.stopPr, ids: placed.tasks.filter((t) => t.stopped === true).map((t) => t.id) },
      back: placed.tasks.filter((t) => t.place === 'back'),
      prs: new Map(placed.tasks.filter((t) => t.pr !== null).map((t) => [t.id, t.pr])),
    };
    if (!settled) remember(key, { answer: ans, known: nextKnown, again, lastChecked: checkedAt, at: checkedMs, repo, talk: nextTalk, look });
    return ans;
  })();

  work.catch(() => {});
  try {
    const res = await Promise.race([work, deadlinePromise]);
    settled = true;
    return res;
  } catch (err) {
    const res = keepUnknown(whyOfError(err, timedOut || deadlineCtrl.signal.aborted), repo);
    settled = true;
    return res;
  } finally {
    clearTimeout(deadlineTimer);
    for (const t of ends) clearTimeout(t);
  }
}

/**
 * What the last look saw finished, merged or closed there, and nobody sent again since (`sent`: Map id → ms). It stays true when the
 * answer is older than PASS_FRESH_MS: the agents' word "in the cloud" is older still. No request.
 */
function endedOf(had, sent, repo) {
  const look = had && had.look;
  if (!look || !Array.isArray(look.back) || !look.back.length) return [];
  if (repo && look.repo.toLowerCase() !== repo.toLowerCase()) return [];
  return look.back.filter((t) => !(sent.get(t.id) > look.at));
}
const withEnded = (pass, ended) => (pass.state === 'unknown' && ended.length ? { ...pass, ended } : pass);

/**
 * For Home, which has only the agents' reports: the answer the project's page would show of the last look, by the same rule
 * (passNow). `items` = workers.js passItemsOf()'s. No request, never throws.
 */
export function passForHome(domain, project, { items = [], repository = null } = {}) {
  const had = _kept.get(`${domain}/${project}`);
  if (!had) return noneAnswer();
  const sent = new Map();
  for (const it of Array.isArray(items) ? items : []) {
    if (!it || it.place !== 'cloud' || it.open !== true || typeof it.task !== 'string' || !TASK_ID_RE.test(it.task)) continue;
    sent.set(it.task, parseIsoMs(it.sentAt) ?? parseIsoMs(it.takenAt));
  }
  let pass = keptPass(domain, project);
  const other = Boolean(repository && had.repo && had.repo.toLowerCase() !== repository.toLowerCase());
  if (pass.state === 'checked' && (other || outdated(pass, sent))) pass = unknownAnswer('old', pass.checkedAt);
  return withEnded(pass, other ? [] : endedOf(had, sent, null));
}
/** Reported sent after that answer, or not in it at all. */
function outdated(pass, sent) {
  const have = new Set(pass.tasks.map((x) => x.id));
  return [...sent].some(([id, at]) => !have.has(id) || at > Date.parse(pass.checkedAt));
}

/** The kept answer, or `unknown` when it is a `checked` one past its time. No reading, no request. */
export function keptPass(domain, project) {
  const had = _kept.get(`${domain}/${project}`);
  if (!had) return noneAnswer();
  const age = nowMs() - Date.parse(had.answer.checkedAt || '');
  return had.answer.state === 'checked' && !(age >= 0 && age <= PASS_FRESH_MS) ? unknownAnswer('old', had.answer.checkedAt) : had.answer;
}

/**
 * For GET …/tasks, which hands its own answer over: the kept answer against what this computer knows NOW, and whether
 * the page should have GitHub asked. A task begun since is `here`; one reported sent since, or another repository,
 * makes the answer old. No request. → { pass, ask }
 */
export async function passNow(domain, project, payload, { readWorkers } = {}) {
  const sig = await signalOf(domain, project, { payload, readWorkers });
  if (sig.skip) return { pass: noneAnswer(), ask: false };
  const had = _kept.get(`${domain}/${project}`);
  let pass = keptPass(domain, project);
  if (!sig.signal && pass.state === 'none') return { pass, ask: false };
  const { repo } = await projectGitHub(domain, project);
  if (pass.state === 'checked') {
    const have = new Set(pass.tasks.map((x) => x.id));
    if (sig.doubt || !repo || had.repo.toLowerCase() !== repo.toLowerCase() || outdated(pass, sig.sent)) {
      pass = unknownAnswer('old', pass.checkedAt);
    } else {
      const machine = ws.machineId();
      const begun = sig.board.filter((b) => b.state === 'in-progress' && !have.has(b.id))
        .map((b) => ({ id: b.id, place: 'here', lab: null, since: boardSinceIso(b), pr: null, onThis: isOnThis(b, machine) }));
      if (begun.length) pass = checkedAnswer(pass.checkedAt, [...pass.tasks, ...begun].sort((a, b) => idNum(a.id) - idNum(b.id)), pass.mainChanged);
    }
  }
  return { pass: withEnded(pass, endedOf(had, sig.sent, repo)), ask: Boolean(sig.signal && repo) };
}

function askUrlOf(validRepo, id, pr, q) {
  if (!validRepo) return null;
  if (Number.isInteger(pr) && pr > 0) {
    const m = typeof q === 'string' ? COMMENT_Q_RE.exec(q) : null;
    return `https://github.com/${validRepo}/pull/${pr}${m ? `#issuecomment-${m[1]}` : ''}`;
  }
  return `https://github.com/${validRepo}/pulls?q=${encodeURIComponent(`is:pr head:task/${id}`)}`;
}

/**
 * Tasks of `(domain, project)` waiting for the owner's answer, combining the
 * last checked GitHub look with agents' own `asksAt` reports. No request; never throws.
 * → sorted by task number: `[{ id, since, pr, url, q }]`.
 */
export function asksOf(domain, project, { items = [], tasks = [], repository = null } = {}) {
  try {
    const had = _kept.get(`${domain}/${project}`);
    const look = had && had.look ? had.look : null;
    const doneIds = new Set();
    for (const t of Array.isArray(tasks) ? tasks : []) {
      if (t && typeof t.id === 'string' && DONE_STATES.has(String(t.state || '').trim().toLowerCase())) doneIds.add(t.id);
    }
    const hereIds = new Set();
    for (const it of Array.isArray(items) ? items : []) {
      if (it && typeof it.task === 'string' && it.place === 'here') hereIds.add(it.task);
    }
    const rawRepo = (look && look.repo) || repository || null;
    const validRepo = typeof rawRepo === 'string' && REPO_FULL_RE.test(rawRepo) ? rawRepo : null;

    const byId = new Map();
    if (look && look.asks instanceof Map) {
      for (const [id, a] of look.asks) {
        if (!TASK_ID_RE.test(id) || doneIds.has(id) || hereIds.has(id)) continue;
        const pr = Number.isInteger(a && a.pr) && a.pr > 0 ? a.pr : null;
        const q = a && typeof a.q === 'string' ? a.q : '';
        const since = a && typeof a.since === 'string' ? a.since : null;
        byId.set(id, { id, since, pr, url: askUrlOf(validRepo, id, pr, q), q });
      }
    }
    for (const it of Array.isArray(items) ? items : []) {
      if (!it || typeof it.task !== 'string' || !TASK_ID_RE.test(it.task)) continue;
      if (it.place !== 'cloud' || typeof it.asksAt !== 'string' || !it.asksAt) continue;
      if (doneIds.has(it.task) || hereIds.has(it.task) || byId.has(it.task)) continue;
      const asksMs = Date.parse(it.asksAt);
      if (look && look.ids instanceof Set && look.ids.has(it.task) && Number.isFinite(asksMs) && look.at >= asksMs) continue;
      const rawPr = look && look.prs instanceof Map ? look.prs.get(it.task) : null;
      const pr = Number.isInteger(rawPr) && rawPr > 0 ? rawPr : null;
      byId.set(it.task, { id: it.task, since: it.asksAt, pr, url: askUrlOf(validRepo, it.task, pr, ''), q: '' });
    }
    return [...byId.values()].sort((a, b) => idNum(a.id) - idNum(b.id) || a.id.localeCompare(b.id));
  } catch {
    return [];
  }
}

/**
 * Tasks of `(domain, project)` stuck on GitHub (order mismatch or unchecked
 * past CHECK_LATE_MS), from the last checked GitHub look. No request; never throws.
 * → sorted by task number: `[{ id, what, pr }]`; behind them one `{ id: 'stop', what: 'stopped', pr }` for the whole
 * project while `pass-stop` holds a task that is still out.
 */
export function stuckOf(domain, project, { items = [], tasks = [] } = {}) {
  try {
    const had = _kept.get(`${domain}/${project}`);
    const look = had && had.look ? had.look : null;
    if (!look || !(look.stuck instanceof Map) || (look.stuck.size === 0 && !look.stop)) return [];
    const doneIds = new Set();
    for (const t of Array.isArray(tasks) ? tasks : []) {
      if (t && typeof t.id === 'string' && DONE_STATES.has(String(t.state || '').trim().toLowerCase())) doneIds.add(t.id);
    }
    const hereIds = new Set();
    for (const it of Array.isArray(items) ? items : []) {
      if (it && typeof it.task === 'string' && it.place === 'here') hereIds.add(it.task);
    }
    const out = [];
    for (const [id, s] of look.stuck) {
      if (!TASK_ID_RE.test(id) || doneIds.has(id) || hereIds.has(id)) continue;
      if (!s || (s.what !== 'order' && s.what !== 'unchecked')) continue;
      const pr = Number.isInteger(s.pr) && s.pr > 0 ? s.pr : null;
      out.push({ id, what: s.what, pr });
    }
    out.sort((a, b) => idNum(a.id) - idNum(b.id) || a.id.localeCompare(b.id));
    if (look.stop && look.stop.ids.some((id) => !doneIds.has(id) && !hereIds.has(id))) out.push({ id: 'stop', what: 'stopped', pr: look.stop.pr });
    return out;
  } catch {
    return [];
  }
}

/** Projects whose kept GitHub look currently holds at least one waiting question or stuck task. No request. */
export function askedProjects() {
  const out = [];
  for (const [key, entry] of _kept) {
    const look = entry && entry.look;
    const hasAsks = look && look.asks instanceof Map && look.asks.size > 0;
    const hasStuck = look && ((look.stuck instanceof Map && look.stuck.size > 0) || (look.stop && look.stop.ids.length > 0));
    if (!hasAsks && !hasStuck) continue;
    const slash = key.indexOf('/');
    if (slash <= 0 || slash === key.length - 1) continue;
    out.push({ domain: key.slice(0, slash), project: key.slice(slash + 1) });
  }
  return out;
}
