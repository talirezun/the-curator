/**
 * src/brain/pull-check.js — v4.20.0 (F58): ASK GITHUB whether the pull requests
 * of a project's tasks were merged. The owner's yes (2026-12-16) and its limits:
 *
 *   · GET only, through github-read-client.js, with the read token of the
 *     repository's owner. The token is a header value and nothing else;
 *   · only pull requests of tasks IN REVIEW, only by a checked number, only in
 *     the repository THIS COMPUTER knows the project by. An address an agent
 *     wrote is never followed;
 *   · only when a person looks: the project page, All projects and Home (Pro
 *     only) call the route when they open and when the window comes back.
 *     Nothing here starts by itself, and no timer, MCP tool, Simple Home or
 *     widget reaches this module;
 *   · one request at a time for a pull request, PAUSE_MS between two, and
 *     silence for as long as GitHub asks for it.
 *
 * ONLY `merged: true` from GitHub is merged. A 404 or a 403 says that this app
 * cannot see it, never that it is not merged. Every other trouble is
 * `unreachable`. No message of GitHub's leaves this module, only a state.
 */
import * as ws from './working-state.js';
import { projectGitHub } from './orchestration-view.js';
import { readGitHubReadToken, createGitHubReadClient, READ_ERROR_CODES } from './github-read-client.js';
import { readPulls, keepPulls, pullNumberOf } from './pull-seen.js';

/** Short on purpose: a person who merges and comes straight back must not find the old answer. */
export const PAUSE_MS = 5000;
export const TIMEOUT_MS = 8000;
export const MAX_ASK = 20;
const LIMIT_DEFAULT_MS = 60 * 1000;
const LIMIT_MAX_MS = 65 * 60 * 1000;

let _deps = null;
/** TEST-ONLY: { fetchImpl, readToken, now }; null restores and forgets what this process asked. */
export function __setPullCheckForTest(d) { _deps = d || null; _asked.clear(); _quietUntil = 0; }
const now = () => (_deps && _deps.now ? _deps.now() : Date.now());

const _asked = new Map();   // "owner/repo#n" → { at, run }
let _quietUntil = 0;        // GitHub asked for silence until then

/** Has GitHub asked for silence? One answer for this module and pass-check.js. */
export const quietNow = () => now() < _quietUntil;
/** Keeps silence for as long as GitHub asks. → true when `err` was such a wish. */
export function noteQuiet(err) {
  const code = err && err.code;
  if (code === READ_ERROR_CODES.RATE_LIMIT || (err && (err.status === 429 || err.waitMs || err.limited))) {
    _quietUntil = now() + Math.min(LIMIT_MAX_MS, Math.max(1000, err.waitMs || LIMIT_DEFAULT_MS));
    return true;
  }
  return false;
}

async function ask(client, repo, n) {
  const [owner, name] = repo.split('/');
  try {
    const p = await client.getPull(owner, name, n);
    const head = p.head ? { head: p.head } : {};
    if (p.merged) return { state: 'merged', mergedAt: p.mergedAt, ...head };
    if (p.state === 'closed') return { state: 'closed', closedAt: p.closedAt, ...head };
    return { state: 'open', ...(p.mergeable === false ? { clash: true, ...(p.base ? { base: p.base } : {}) } : {}), ...head };
  } catch (err) {
    if (noteQuiet(err)) return { state: 'unreachable' };
    const code = err && err.code;
    if (code === READ_ERROR_CODES.NOT_FOUND || code === READ_ERROR_CODES.UNAUTHORISED) return { state: 'no-access' };
    return { state: 'unreachable' };
  }
}

/** One pull request: the request that is out, or the answer of a moment ago, or a new one. */
function askOnce(client, repo, n) {
  const key = `${repo.toLowerCase()}#${n}`;
  const had = _asked.get(key);
  if (had && (had.out || now() - had.at < PAUSE_MS)) return had.run;
  const e = { at: now(), out: true, run: null };
  e.run = ask(client, repo, n).finally(() => { e.out = false; });
  _asked.delete(key); _asked.set(key, e);
  if (_asked.size > 500) _asked.delete(_asked.keys().next().value);
  return e.run;
}

/** Ask about one project's tasks in review and keep the answers. → { ok: true, asked, changed }. Never throws for GitHub's sake. */
export async function checkPulls(domain, project) {
  const tb = await ws.readTaskBoard(domain, project);
  const tasks = tb.board ? tb.board.tasks : [];
  const waiting = tasks.filter((t) => t.state === 'in-review' && t.pr);
  if (!waiting.length) return { ok: true, asked: 0, changed: false };
  const key = `${domain}/${project}`;
  const { repo, tokenSource } = await projectGitHub(domain, project);
  const known = new Set(tasks.map((t) => pullNumberOf(t.pr, repo)).filter(Boolean));
  const had = readPulls().get(key);
  const merged = (n) => had && had.repo === repo && had.pulls.has(n) && had.pulls.get(n).state === 'merged';
  // Merged is final: it is never asked again.
  const numbers = [...new Set(waiting.map((t) => pullNumberOf(t.pr, repo)).filter(Boolean))].filter((n) => !merged(n)).slice(0, MAX_ASK);
  if (!numbers.length) return { ok: true, asked: 0, changed: false };
  const facts = new Map();
  const all = (state) => { for (const n of numbers) if (!facts.has(n)) facts.set(n, { state }); };
  if (!repo) all('no-repo');
  else {
    const token = _deps && _deps.readToken ? _deps.readToken(tokenSource, repo.split('/')[0]) : readGitHubReadToken(tokenSource, repo.split('/')[0]);
    if (!token.ok) all('no-token');
    else {
      const go = (_deps && _deps.fetchImpl) || globalThis.fetch;
      const client = createGitHubReadClient({
        token: token.token, tokenSource, attempts: 1,
        fetchImpl: (url, init) => go(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }),
      });
      for (const n of numbers) {
        if (now() < _quietUntil) break;
        facts.set(n, await askOnce(client, repo, n));
        // Offline or told to wait: the next question would end the same way.
        if (facts.get(n).state === 'unreachable') break;
      }
      // What was not asked keeps its last answer; without one it is not reachable either.
      for (const n of numbers) if (!facts.has(n) && !(had && had.repo === repo && had.pulls.has(n))) facts.set(n, { state: 'unreachable' });
      const requests = client.stats().requests;
      return { ok: true, asked: requests, changed: await keepPulls(key, repo, facts, known, now()) };
    }
  }
  return { ok: true, asked: 0, changed: await keepPulls(key, repo, facts, known, now()) };
}
