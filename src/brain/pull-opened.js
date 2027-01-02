/**
 * src/brain/pull-opened.js — v4.26.1: which merge pull requests this person
 * opened on this computer, so the merge message turns calm until something new
 * happens in the pull request or 24 hours pass.
 *
 * NO NETWORK HERE. One file in the user-data folder (paths.js getOpenedPullsPath),
 * outside domains/, never synced.
 */
import { readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { getOpenedPullsPath } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';

export const OPENED_FOR_MS = 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;
const MAX_PROJECTS = 200;
const MAX_TASKS = 100;
const KEY_RE = /^[a-z0-9][a-z0-9._-]{0,99}\/[a-z0-9][a-z0-9._-]{0,99}$/i;
const TASK_RE = /^(?:ask:)?T-\d{3,9}$/;
const UNSEEN_STATES = new Set(['no-token', 'no-access', 'no-repo']);
const isoOr = (v) => (typeof v === 'string' && v.length < 40 && Number.isFinite(Date.parse(v)) ? v : null);

function cleanRec(r, allowEmptyPr = false) {
  if (!r || typeof r !== 'object' || !isoOr(r.at) || typeof r.pr !== 'string' || (!allowEmptyPr && !r.pr)) return null;
  return {
    at: r.at,
    pr: r.pr.slice(0, 300),
    head: typeof r.head === 'string' && r.head ? r.head.slice(0, 128) : null,
    review: typeof r.review === 'string' ? r.review.slice(0, 200) : '',
    clash: r.clash === true,
    closed: r.closed === true,
  };
}

/** Map "domain/project" → Map taskId → { at, pr, head, review, clash, closed }. Never throws. */
export function readOpened() {
  const out = new Map();
  try {
    const j = JSON.parse(readFileSync(getOpenedPullsPath(), 'utf8'));
    if (!j || j.v !== 1 || !j.projects || typeof j.projects !== 'object') return out;
    for (const [key, tasks] of Object.entries(j.projects).slice(0, MAX_PROJECTS)) {
      if (!KEY_RE.test(key) || !tasks || typeof tasks !== 'object') continue;
      const m = new Map();
      for (const [id, r] of Object.entries(tasks).slice(0, MAX_TASKS)) {
        const x = TASK_RE.test(id) ? cleanRec(r, id.startsWith('ask:')) : null;
        if (x) m.set(id, x);
      }
      if (m.size) out.set(key, m);
    }
  } catch { /* nothing kept */ }
  return out;
}

/** The facts of a merge task that tell whether anything changed since it was opened. Pure. */
export function signOf(task, head = null) {
  const r = task && task.reviewed && typeof task.reviewed === 'object' ? task.reviewed : null;
  return {
    pr: task && task.pr != null ? String(task.pr) : '',
    head: typeof head === 'string' && head ? head : null,
    review: r ? [r.result || '', r.commit || '', r.at || ''].join('|') : '',
    clash: !!(task && task.github && task.github.clash === true),
    closed: !!(task && task.github && task.github.state === 'closed'),
  };
}

/** What a kept open record says about `task` now: {}, { openedNews: true }, or { opened: { at } }. Pure. */
export function openedOn(task, sign, rec, now = Date.now()) {
  if (!rec || !sign || rec.pr !== sign.pr) return {};
  if (
    // No newest commit was known at the press: nobody can say which one was seen, so the first known one counts as new.
    (sign.head && sign.head !== rec.head)
    || (sign.review !== rec.review && sign.review !== '')
    || (sign.clash === true && rec.clash === false)
    || (sign.closed === true && rec.closed === false)
  ) return { openedNews: true };
  const state = task && task.github && task.github.state;
  const age = now - Date.parse(rec.at);
  if (!sign.clash && !sign.closed && !UNSEEN_STATES.has(state) && age + CLOCK_SKEW_MS >= 0 && age < OPENED_FOR_MS) {
    return { opened: { at: rec.at } };
  }
  return {};
}

/** What a kept open record says about a waiting question (its number `q`, asked `since`) now: {}, { openedNews: true }, or { opened: { at } }. Pure. */
export function askOpenedOn(q, rec, now = Date.now(), since = null) {
  if (!rec) return {};
  if (rec.head && q && rec.head !== q) return { openedNews: true };
  // Without a comment's number on one side (the label alone, an agent's report, comments that cannot be read): a question
  // asked AFTER the person opened is a new one. It was quiet for the rest of the 24 hours, the dot off.
  const sinceMs = typeof since === 'string' ? Date.parse(since) : NaN;
  if (!(rec.head && q) && Number.isFinite(sinceMs) && sinceMs > Date.parse(rec.at)) return { openedNews: true };
  const age = now - Date.parse(rec.at);
  if (age + CLOCK_SKEW_MS >= 0 && age < OPENED_FOR_MS) return { opened: { at: rec.at } };
  return {};
}

/** Attach `opened` / `news` to a project's waiting-question list; reads the file only when non-empty. */
export function withAskOpened(domain, project, asks, now = Date.now(), openedMap = null) {
  if (!Array.isArray(asks) || !asks.length) return [];
  const all = openedMap || readOpened();
  const proj = all.get(`${domain}/${project}`);
  if (!proj) return asks;
  return asks.map((a) => {
    const o = askOpenedOn(a.q, proj.get(`ask:${a.id}`), now, a.since);
    if (o.openedNews) return { ...a, news: true };
    if (o.opened) return { ...a, opened: o.opened };
    return a;
  });
}

async function writeOpened(all) {
  const projects = Object.fromEntries(
    [...all].slice(-MAX_PROJECTS).map(([k, m]) => [k, Object.fromEntries([...m].slice(-MAX_TASKS))])
  );
  const file = getOpenedPullsPath();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFileAtomic(file, JSON.stringify({ v: 1, projects }, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
}

let _chain = Promise.resolve();
function serial(fn) {
  const p = _chain.then(fn, fn);
  _chain = p.catch(() => {});
  return p;
}

/** Record that this person opened `taskId`'s pull request now. → true. */
export function noteOpened(domain, project, taskId, sign, now = Date.now()) {
  return serial(async () => {
    const key = `${domain}/${project}`;
    const all = readOpened();
    const tasks = all.get(key) || new Map();
    tasks.delete(taskId);
    tasks.set(taskId, {
      at: new Date(now).toISOString(),
      pr: sign && sign.pr != null ? String(sign.pr) : '',
      head: sign && typeof sign.head === 'string' && sign.head ? sign.head : null,
      review: sign && typeof sign.review === 'string' ? sign.review : '',
      clash: !!(sign && sign.clash === true),
      closed: !!(sign && sign.closed === true),
    });
    all.delete(key);
    all.set(key, tasks);
    await writeOpened(all);
    return true;
  });
}
