#!/usr/bin/env node
/**
 * OFFLINE — v4.27.0: a cloud task that waits for the owner's answer or is stuck (server half).
 *
 *   §1 askOf truth table: every rule, owner-only comments (actsForOwner), stranger filtering,
 *      bell only from github-actions[bot], order mismatch, other task id, quoted Answer,
 *      older Answer, 2 questions (ordered by id, not clock), label-is-the-question
 *   §2 whole look with stand-in GitHub: question → asks, stranger ignored, answered → gone,
 *      asked again → new q, label without comment, label taken off (silent keeps, complete drops),
 *      comments 403 → label decides, comments malformed → unknown, hostile text & token never leak
 *   §3 request count (2 tasks, 1 with pass-me = 8 first time, 7 on repeat when unchanged & >60s old),
 *      10 min stale pass keeps known question, merged/closed/brought back clears it
 *   §4 asksOf from agents' reports alone (`asksAt`) and overruled by a later GitHub look
 *   §5 workers.js `asks`: set, repeat, false, quiet 5-min writes, end, sent, not cloud,
 *      damaged read, byte-identity without asks, passItemsOf `asksAt`
 *   §6 readNeedsRows (one asks row, no blocked twin, merge kept), pull-opened (`askOpenedOn`,
 *      `withAskOpened`), PUT /api/needs/opened, GET/POST tasks, presence `asks`, glance `asks`
 *   §7 stuck tasks (order mismatch, unchecked border & rules, organisation refusal,
 *      readNeedsRows stuck rows & routes)
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, counter } from './test-helpers/orchestration-world.mjs';
import { makePassGithub } from './fixtures/pass-github.js';

const { ok, section, done } = counter();
const realFetch = globalThis.fetch;
const W = await makeWorld('pass-asks');
const { WS, DOMAINS, TMP } = W;
globalThis.fetch = () => { throw new Error('a real request'); };

const C = await import(W.mod('src/brain/pass-check.js'));
const PullCheck = await import(W.mod('src/brain/pull-check.js'));
const WK = await import(W.mod('src/brain/workers.js'));
const PO = await import(W.mod('src/brain/pull-opened.js'));
const NS = await import(W.mod('src/brain/needs-summary.js'));
const Glance = await import(W.mod('src/brain/glance.js'));
const { setProjectRepo } = await import(W.mod('src/brain/config.js'));
const Comp = await import(W.mod('src/routes/computers.js'));
const NeedsRouterMod = await import(W.mod('src/routes/needs.js'));
const MemoryRouter = (await import(W.mod('src/routes/memory.js'))).default;

const TOKEN = 'github_pat_' + 'AsKsT3sT99'.repeat(4);
const D = 'work';
W.makeDomain(D);
const M = WS.machineId();
const O = `claude-code/${M}`;
const A = `codex/${M}`;
const FOLDER = path.join(TMP, 'repo');
mkdirSync(path.join(FOLDER, '.git'), { recursive: true });
writeFileSync(path.join(FOLDER, '.git', 'config'), '[remote "origin"]\n\turl = git@github.com:ana-org/site.git\n');

const SHA = (n) => String(n).padStart(40, 'c').slice(0, 40);
const MIN = 60 * 1000;
let clock = Date.parse('2026-12-28T12:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();

async function project(name, lines, { folder = true } = {}) {
  await WS.createProject(D, name, {});
  for (const sc of ['claude-code', 'codex']) {
    await WS.saveWorkingState(D, { project: name, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  }
  await WS.setOrchestration(D, name, { on: true, orchestrator: O, excluded: [], expect: 0 });
  const s = await WS.saveSpec(D, name, { scope: 'claude-code', baseVersion: 0, text: `## Goal\nShip.\n\n## Tasks\n${lines.join('\n')}\n` });
  if (!s.ok) throw new Error(JSON.stringify(s));
  if (folder) setProjectRepo(D, name, FOLDER);
  return name;
}

const line = (id, state = 'in-progress', by = A) => `- [ ] ${id} Task ${id} | status: ${state} | by: ${by}`;

function writeWorkers(domain, proj, scope, machine, workers, savedIso) {
  const dir = path.join(DOMAINS, domain, 'state', proj, scope, machine);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'workers.json'), JSON.stringify({ v: 1, saved: savedIso, workers, plans: [] }, null, 2));
}

function bind(gh) {
  PullCheck.__setPullCheckForTest({ now: () => clock });
  C.__setPassCheckForTest({
    now: () => clock,
    readToken: () => ({ ok: true, token: TOKEN }),
    fetchImpl: gh.fetch,
  });
}

// ── §1 askOf truth table ─────────────────────────────────────────────────
section('§1 askOf truth table');
{
  const T1 = iso(clock - 10 * MIN);
  const T2 = iso(clock - 5 * MIN);
  const T3 = iso(clock - 2 * MIN);
  const OWNER = 'Ana-Org';
  const c = (id, opening, author = 'ana-org', at = T1, association = 'OWNER') => ({ id, opening, author, at, association });

  ok(C.askOf('T-004', { labels: ['pass-me', 'pass-answered'], comments: [c(1, 'Question (T-004): hi')], owner: OWNER }) === null, 'pass-answered → null');
  ok(JSON.stringify(C.askOf('T-004', { labels: ['pass-me'], comments: null, owner: OWNER })) === JSON.stringify({ since: null, q: '' }), 'pass-me + comments unknown → { since: null, q: "" }');
  ok(C.askOf('T-004', { labels: [], comments: null, owner: OWNER }) === null, 'no pass-me + comments unknown → null');

  // pass-me on: all 4 call openings
  for (const [name, opening, author, assoc, expectOrder] of [
    ['Question', 'Question (T-004): which port?', 'ana-org', 'OWNER', false],
    ['Stands still', 'Stands still (T-004): no push for 3 hours.', 'ana-org', 'OWNER', false],
    ['Order does not match', 'Order does not match (T-004): extra file', 'ana-org', 'OWNER', true],
    ['bell', '@ana-org This check does not count', 'github-actions[bot]', 'NONE', false],
  ]) {
    const res = C.askOf('T-004', { labels: ['pass-me'], comments: [c(11, opening, author, T1, assoc)], owner: OWNER });
    ok(res && res.since === T1 && res.q === 'c11' && (expectOrder ? res.order === true : !('order' in res)), `pass-me + ${name} → asks c11`, res);
  }

  // Order does not match ignores a newer owner Answer (must be sent again)
  const ordAns = C.askOf('T-004', {
    labels: ['pass-me'],
    comments: [c(10, 'Order does not match (T-004): bad'), c(12, 'Answer: go on', 'ana-org', T2, 'OWNER')],
    owner: OWNER,
  });
  ok(ordAns && ordAns.q === 'c10' && ordAns.order === true, 'Order does not match + newer owner Answer → still order: true', ordAns);

  // pass-me on: answered vs older answer vs no call
  ok(C.askOf('T-004', {
    labels: ['pass-me'],
    comments: [c(10, 'Question (T-004): A or B?', 'ana-org', T1), c(12, 'Answer: A', 'ana-org', T2)],
    owner: OWNER,
  }) === null, 'pass-me + call + newer owner Answer (case-insensitive) → null');

  // Stranger's Question / Answer / Stands still / Order mismatch does nothing across associations & logins
  const badActors = [
    ['ana-org', 'NONE'],
    ['ana-org', 'CONTRIBUTOR'],
    ['ana-org', 'COLLABORATOR'],
    ['ana-org', 'MEMBER'],
    ['other-owner', 'OWNER'],
    ['stranger', 'NONE'],
  ];
  for (const [who, assoc] of badActors) {
    const sq = C.askOf('T-004', { labels: ['pass-me'], comments: [c(11, 'Question (T-004): hi', who, T1, assoc)], owner: OWNER });
    const ss = C.askOf('T-004', { labels: ['pass-me'], comments: [c(11, 'Stands still (T-004): stuck', who, T1, assoc)], owner: OWNER });
    const so = C.askOf('T-004', { labels: ['pass-me'], comments: [c(11, 'Order does not match (T-004): bad', who, T1, assoc)], owner: OWNER });
    const sa = C.askOf('T-004', {
      labels: ['pass-me'],
      comments: [c(10, 'Question (T-004): A or B?', 'ana-org', T1), c(12, 'Answer: A', who, T2, assoc)],
      owner: OWNER,
    });
    const newerQ = C.askOf('T-004', {
      labels: ['pass-me'],
      comments: [c(10, 'Question (T-004): real?', 'ana-org', T1), c(20, 'Question (T-004): hijack?', who, T2, assoc)],
      owner: OWNER,
    });
    ok(sq && sq.q === '' && sq.since === null, `stranger Question (${who}/${assoc}) ignored`, sq);
    ok(ss && ss.q === '' && ss.since === null, `stranger Stands still (${who}/${assoc}) ignored`, ss);
    ok(so && so.q === '' && !('order' in so), `stranger Order mismatch (${who}/${assoc}) ignored`, so);
    ok(sa && sa.q === 'c10', `stranger Answer (${who}/${assoc}) does not clear question`, sa);
    ok(newerQ && newerQ.q === 'c10' && newerQ.since === T1, `stranger newer Question (${who}/${assoc}) does not change q`, newerQ);
  }

  // Bell's call counts ONLY from github-actions[bot]
  const bellStranger = C.askOf('T-004', { labels: ['pass-me'], comments: [c(11, '@ana-org This check does not count', 'stranger', T1, 'NONE')], owner: OWNER });
  const bellOwner = C.askOf('T-004', { labels: ['pass-me'], comments: [c(11, '@ana-org This check does not count', 'ana-org', T1, 'OWNER')], owner: OWNER });
  ok(bellStranger && bellStranger.q === '' && bellOwner && bellOwner.q === '', 'bell call from non-bot does not count', { bellStranger, bellOwner });

  // The bell takes "answer: A" (GitHub's startsWith ignores capitals); the row must go when the bell lets the agent go on.
  ok(C.askOf('T-004', {
    labels: ['pass-me'],
    comments: [c(10, 'Question (T-004): A or B?', 'ana-org', T1), c(12, 'answer: A', 'ana-org', T2)],
    owner: OWNER,
  }) === null && C.askOf('T-004', { labels: ['pass-me'], comments: [c(10, 'Question (T-004): A or B?', 'ana-org', T1), c(12, 'Answering later', 'ana-org', T2)], owner: OWNER }) !== null,
  'the owner\'s "answer:" in small letters clears the question as the bell reads it; "Answering later" does not');

  const olderAns = C.askOf('T-004', {
    labels: ['pass-me'],
    comments: [c(5, 'Answer: old', 'ana-org', T2), c(10, 'Question (T-004): new?', 'ana-org', T1)],
    owner: OWNER,
  });
  ok(olderAns && olderAns.q === 'c10', 'Answer older by id (even with later clock) does not clear newer question', olderAns);

  ok(C.askOf('T-004', {
    labels: ['pass-me'],
    comments: [c(5, 'Answer: go ahead', 'ana-org', T1)],
    owner: OWNER,
  }) === null, 'pass-me + no call + owner Answer → null');

  const noCall = C.askOf('T-004', { labels: ['pass-me'], comments: [c(5, 'Just a note', 'ana-org', T1)], owner: OWNER });
  ok(noCall && noCall.since === null && noCall.q === '', 'pass-me + no call + no answer → { since: null, q: "" }', noCall);

  // Another task's id is ignored
  const otherId = C.askOf('T-004', { labels: ['pass-me'], comments: [c(10, 'Question (T-005): wrong task', 'ana-org', T1)], owner: OWNER });
  ok(otherId && otherId.q === '' && otherId.since === null, 'Question for another task id ignored', otherId);
  const prefixId = C.askOf('T-004', { labels: ['pass-me'], comments: [c(10, 'Question (T-0041): wrong task', 'ana-org', T1)], owner: OWNER });
  ok(prefixId && prefixId.q === '' && prefixId.since === null, 'Question (T-0041) does not match T-004', prefixId);

  // Question that quotes "Answer:" inside its opening
  const quoted = C.askOf('T-004', {
    labels: ['pass-me'],
    comments: [c(15, 'Question (T-004): reply with "Answer: yes" please', 'ana-org', T1)],
    owner: OWNER,
  });
  ok(quoted && quoted.q === 'c15', 'Question quoting "Answer:" inside is still a question', quoted);

  // 2 questions: newest by id wins even if clock is earlier
  const twoQ = C.askOf('T-004', {
    labels: ['pass-me'],
    comments: [c(20, 'Question (T-004): second', 'ana-org', T1), c(10, 'Question (T-004): first', 'ana-org', T3)],
    owner: OWNER,
  });
  ok(twoQ && twoQ.q === 'c20' && twoQ.since === T1, '2 questions: highest id wins, not clock', twoQ);

  // Without pass-me: always null (the label IS the question; a comment alone never keeps it)
  ok(C.askOf('T-004', { labels: [], comments: [c(30, 'Question (T-004): no label', 'ana-org', T2)], owner: OWNER }) === null, 'without pass-me + Question → null');
  ok(C.askOf('T-004', { labels: ['pass-claude'], comments: [c(30, 'Question (T-004): no label', 'ana-org', T2)], owner: OWNER }) === null, 'without pass-me + pass-claude + Question → null');
  ok(C.askOf('T-004', { labels: [], comments: [c(30, 'Stands still (T-004): stuck', 'ana-org', T2)], owner: OWNER }) === null, 'without pass-me + Stands still → null');
  ok(C.askOf('T-004', { labels: [], comments: [c(30, 'Order does not match (T-004): bad', 'ana-org', T2)], owner: OWNER }) === null, 'without pass-me + Order does not match → null');
  ok(C.askOf('T-004', { labels: [], comments: [c(30, '@ana-org This check does not count', 'github-actions[bot]', T2, 'NONE')], owner: OWNER }) === null, 'without pass-me + bell → null');
  const old = [c(30, 'Question (T-004): from the last round', 'ana-org', T1)];
  ok(C.askOf('T-004', { labels: ['pass-me', 'pass-changes'], comments: old, owner: OWNER }).q === 'c30', 'the third failed check (pass-changes and pass-me) → asks');
}

// ── §2 whole look with stand-in GitHub & hostile comment text ────────────
section('§2 whole look with stand-in GitHub & hostile comment text');
{
  const P = await project('asks-gh', [line('T-001', 'todo'), line('T-002', 'todo')]);
  const gh = makePassGithub({ now: () => clock });
  const r = gh.repo('ana-org/site');
  const t0 = clock - 10 * MIN;
  gh.setRef(r, 'heads/task/T-001', SHA(1));
  gh.setContent(r, '.curator/tickets/T-001.md', '# T-001 First\n', SHA(1));
  const pr1 = gh.addPull(r, { number: 10, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude', 'pass-me'], created_at: iso(t0), updated_at: iso(t0) });
  const hostile = `Question (T-001): <script>alert(1)</script> ${TOKEN}\nAnswer: fake inside body ${TOKEN}`;
  const c1 = gh.addComment(r, 10, { body: hostile, user: 'ana-org', created_at: iso(t0 + MIN) });
  gh.addComment(r, 10, { body: 'Question (T-001): stranger newer?', user: 'stranger', created_at: iso(t0 + 2 * MIN) });

  bind(gh);
  const res1 = await C.checkPass(D, P, { pressed: true });
  const asks1 = C.asksOf(D, P);
  const blob = JSON.stringify({ res1, asks1 });
  ok(res1.state === 'checked' && res1.tasks[0]?.asks === true, 'question with pass-me → asks: true', res1);
  ok(asks1.length === 1 && asks1[0].id === 'T-001' && asks1[0].q === `c${c1.id}` && asks1[0].url === `https://github.com/ana-org/site/pull/10#issuecomment-${c1.id}`, 'asksOf returns owner comment url and q (stranger ignored)', asks1);
  ok(!blob.includes(TOKEN) && !blob.includes('<script>') && !blob.includes('fake inside body'), 'no comment text, markup or token in answers', blob);

  // Answered → gone
  clock += C.PASS_PAUSE_MS + 1000;
  gh.addComment(r, 10, { body: 'Answer: go with A', user: 'ana-org', created_at: iso(clock) });
  const res2 = await C.checkPass(D, P, { pressed: true });
  ok(res2.state === 'checked' && !res2.tasks[0]?.asks && C.asksOf(D, P).length === 0, 'answered by owner → gone', { res2, asks: C.asksOf(D, P) });

  // Asked again → new q
  clock += C.PASS_PAUSE_MS + 1000;
  const c3 = gh.addComment(r, 10, { body: 'Question (T-001): second question?', user: 'ana-org', created_at: iso(clock) });
  const res3 = await C.checkPass(D, P, { pressed: true });
  const asks3 = C.asksOf(D, P);
  ok(res3.state === 'checked' && asks3.length === 1 && asks3[0].q === `c${c3.id}` && asks3[0].q !== `c${c1.id}`, 'asked again → new q', asks3);

  // Label taken off: incomplete look (GitHub silent) keeps the known question; next complete look drops it although comment stays
  pr1.labels = [{ name: 'pass-claude' }];
  pr1.updated_at = iso(clock);
  gh.sw.offline = true;
  clock += C.PASS_PAUSE_MS + 1000;
  const resSilent = await C.checkPass(D, P, { pressed: true });
  ok(resSilent.state === 'unknown' && C.asksOf(D, P).length === 1, 'label taken off + GitHub silent (incomplete look) → keeps known question', { resSilent, asks: C.asksOf(D, P) });
  gh.sw.offline = false;
  clock += C.PASS_PAUSE_MS + 1000;
  const resOff = await C.checkPass(D, P, { pressed: true });
  ok(resOff.state === 'checked' && !resOff.tasks[0]?.asks && C.asksOf(D, P).length === 0, 'label taken off → row gone on next complete look although comment stays', { resOff, asks: C.asksOf(D, P) });

  // Label without a comment
  pr1.labels = [{ name: 'pass-claude' }, { name: 'pass-me' }];
  r.comments.set(10, []);
  pr1.updated_at = iso(clock + 1000);
  clock += C.PASS_PAUSE_MS + 2000;
  const res4 = await C.checkPass(D, P, { pressed: true });
  const asks4 = C.asksOf(D, P);
  ok(res4.state === 'checked' && res4.tasks[0]?.asks === true && asks4.length === 1 && asks4[0].q === '' && asks4[0].since === null && asks4[0].url === 'https://github.com/ana-org/site/pull/10', 'label without comment → asks with empty q and PR url', asks4);

  // Comments refused (403, no rate limit) and label on → checked, label decides
  pr1.labels = [{ name: 'pass-claude' }, { name: 'pass-me' }];
  pr1.updated_at = iso(clock);
  gh.sw.routes = { comments: { status: 403 } };
  clock += C.PASS_PAUSE_MS + 1000;
  const res6 = await C.checkPass(D, P, { pressed: true });
  gh.sw.routes = {};
  ok(res6.state === 'checked' && res6.tasks[0]?.asks === true && C.asksOf(D, P)[0]?.q === '', 'comments 403 + pass-me → checked, label decides', { res6, asks: C.asksOf(D, P) });

  // Comments list broken → unknown
  pr1.updated_at = iso(clock + 1000);
  gh.sw.routes = { comments: { wrongShape: true } };
  clock += C.PASS_PAUSE_MS + 1000;
  const res7 = await C.checkPass(D, P, { pressed: true });
  gh.sw.routes = {};
  ok(res7.state === 'unknown' && res7.why === 'malformed', 'broken comments list → unknown (malformed)', res7);
}

// ── §3 request count, stale 10-min pass, merged/closed/brought back ──────
section('§3 request count, stale pass keeps asks, merged/closed/brought back');
{
  const P = await project('counts', [line('T-001', 'todo'), line('T-002', 'todo')]);
  const gh = makePassGithub({ now: () => clock });
  const r = gh.repo('ana-org/site');
  const t0 = clock - 15 * MIN;
  gh.setRef(r, 'heads/task/T-001', SHA(1));
  gh.setRef(r, 'heads/task/T-002', SHA(2));
  gh.setRef(r, 'heads/claim/T-001-1', SHA(11));
  gh.setContent(r, '.curator/tickets/T-001.md', '# T-001 One\n', SHA(1));
  gh.setContent(r, '.curator/tickets/T-002.md', '# T-002 Two\n', SHA(2));
  const pr1 = gh.addPull(r, { number: 21, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude', 'pass-me'], created_at: iso(t0), updated_at: iso(t0) });
  gh.addPull(r, { number: 22, branch: 'task/T-002', headSha: SHA(2), labels: ['pass-antigravity'], created_at: iso(t0), updated_at: iso(t0) });
  gh.addComment(r, 21, { body: 'Question (T-001): ready?', user: 'ana-org', created_at: iso(t0 + MIN) });
  gh.addActivity(r, { ref: 'claim/T-001-1', timestamp: t0 + 30000, activity_type: 'branch_creation' });
  gh.addActivity(r, { ref: 'main', timestamp: t0 + 60000, activity_type: 'pr_merge' });

  bind(gh);
  gh.resetLog();
  const first = await C.checkPass(D, P, { pressed: true });
  const firstCommentPaths = gh.log.filter((e) => e.path.includes('/comments')).map((e) => e.path);
  ok(first.state === 'checked' && gh.count === 8 && firstCommentPaths.length === 1 && firstCommentPaths[0].includes('/issues/21/comments'),
    `2 tasks (1 with pass-me) first look = 8 requests, 0 comments calls for task without pass-me (got ${gh.count})`, gh.log);

  // Second look with nothing changed (>60s old updatedAt) → 0 comments calls (7 total)
  clock += C.PASS_PAUSE_MS + 1000;
  gh.resetLog();
  const second = await C.checkPass(D, P, { pressed: true });
  const commentCalls = gh.log.filter((e) => e.path.includes('/comments')).length;
  ok(second.state === 'checked' && commentCalls === 0 && gh.count === 7, `second unchanged look reads 0 comments (total ${gh.count})`, gh.log);

  // 10 minutes over → pass unknown (old), question still known
  clock += C.PASS_FRESH_MS + 1000;
  const stale = C.keptPass(D, P);
  ok(stale.state === 'unknown' && stale.why === 'old' && C.asksOf(D, P).length === 1 && C.askedProjects().some((x) => x.domain === D && x.project === P), 'past 10 min: pass is old, question stays known', { stale, asks: C.asksOf(D, P) });

  // GitHub silent: the look is unknown, and nobody has answered, so the question stands
  gh.sw.offline = true;
  const silent = await C.checkPass(D, P, { pressed: true });
  ok(silent.state === 'unknown' && silent.tasks.length === 0 && C.asksOf(D, P).length === 1, 'GitHub silent: unknown, and the question stays known', { silent, asks: C.asksOf(D, P) });
  gh.sw.offline = false;

  // A comment in the very second of the last change moves no `updated_at`: what was read just after a change is read again
  const pr2 = r.pulls.find((p) => p.number === 22);
  pr2.labels = [{ name: 'pass-antigravity' }, { name: 'pass-me' }];
  clock += C.PASS_PAUSE_MS + 1000;
  pr2.updated_at = iso(clock);
  await C.checkPass(D, P, { pressed: true });
  gh.addComment(r, 22, { body: 'Question (T-002): same second?', user: 'ana-org', created_at: iso(clock) });
  clock += C.PASS_PAUSE_MS + 1000;
  await C.checkPass(D, P, { pressed: true });
  const q2 = C.asksOf(D, P).find((a) => a.id === 'T-002');
  ok(C.asksOf(D, P).length === 2 && q2 && q2.q !== '', 'a question in the same second as the last change is seen at the next look', C.asksOf(D, P));
  gh.addComment(r, 22, { body: 'Answer: yes', user: 'ana-org', created_at: iso(clock) });
  clock += C.PASS_PAUSE_MS + 1000;
  await C.checkPass(D, P, { pressed: true });

  // Merged / done / canceled in plan tasks or brought back in items → excluded from asksOf
  ok(C.asksOf(D, P, { tasks: [{ id: 'T-001', state: 'merged' }] }).length === 0, 'merged plan state excludes task from asksOf');
  ok(C.asksOf(D, P, { tasks: [{ id: 'T-001', state: 'done' }] }).length === 0, 'done plan state excludes task from asksOf');
  ok(C.asksOf(D, P, { tasks: [{ id: 'T-001', state: 'canceled' }] }).length === 0, 'canceled plan state excludes task from asksOf');
  ok(C.asksOf(D, P, { items: [{ task: 'T-001', place: 'here' }] }).length === 0, 'brought-back item (place: here) excludes task from asksOf');

  // Closed on GitHub → gone after next look
  pr1.state = 'closed';
  pr1.updated_at = iso(clock);
  gh.delRef(r, 'heads/task/T-001');
  clock += C.PASS_PAUSE_MS + 1000;
  const afterClose = await C.checkPass(D, P, { pressed: true });
  ok(afterClose.state === 'checked' && C.asksOf(D, P).length === 0, 'closed PR on GitHub → gone from asksOf', C.asksOf(D, P));
}

// ── §4 asksOf from agents' reports alone and overruled by later look ─────
section('§4 asksOf from agents reports alone and overruled by later look');
{
  const P = await project('agent-ask', [line('T-005')]);
  const gh = makePassGithub({ now: () => clock });
  const r = gh.repo('ana-org/site');
  const tAsk = iso(clock - 3 * MIN);

  bind(gh);
  // Before any GitHub look: agent report alone produces ask with search URL
  const fromAgent = C.asksOf(D, P, {
    items: [{ id: 'w1', task: 'T-005', place: 'cloud', asksAt: tAsk }],
    repository: 'ana-org/site',
  });
  ok(fromAgent.length === 1 && fromAgent[0].id === 'T-005' && fromAgent[0].since === tAsk && fromAgent[0].pr === null && fromAgent[0].q === ''
    && fromAgent[0].url === 'https://github.com/ana-org/site/pulls?q=is%3Apr%20head%3Atask%2FT-005', 'asksOf from agent asksAt alone', fromAgent);

  // Invalid repository string → url: null
  const badRepo = C.asksOf(D, P, {
    items: [{ id: 'w1', task: 'T-005', place: 'cloud', asksAt: tAsk }],
    repository: 'not a repo / bad',
  });
  ok(badRepo.length === 1 && badRepo[0].url === null, 'invalid repo → url: null', badRepo);

  // Later GitHub look sees T-005 without question (answered) at clock >= tAsk → overrules agent report
  gh.setRef(r, 'heads/task/T-005', SHA(5));
  gh.setContent(r, '.curator/tickets/T-005.md', '# T-005 Five\n', SHA(5));
  gh.addPull(r, { number: 55, branch: 'task/T-005', headSha: SHA(5), labels: ['pass-claude'], created_at: iso(clock - 10 * MIN), updated_at: iso(clock - 2 * MIN) });
  const checked = await C.checkPass(D, P, { pressed: true });
  ok(checked.state === 'checked', 'GitHub look checked T-005');
  const overruled = C.asksOf(D, P, {
    items: [{ id: 'w1', task: 'T-005', place: 'cloud', asksAt: tAsk }],
    repository: 'ana-org/site',
  });
  ok(overruled.length === 0, 'later GitHub look that saw T-005 overrules older asksAt', overruled);

  // Newer asksAt after look.at still shows up (and borrows PR number from look.prs)
  const newerAsk = iso(clock + MIN);
  const afterLook = C.asksOf(D, P, {
    items: [{ id: 'w1', task: 'T-005', place: 'cloud', asksAt: newerAsk }],
    repository: 'ana-org/site',
  });
  ok(afterLook.length === 1 && afterLook[0].pr === 55 && afterLook[0].url === 'https://github.com/ana-org/site/pull/55', 'asksAt newer than look.at shows with PR number from look.prs', afterLook);
}

// ── §5 workers.js asks ───────────────────────────────────────────────────
section('§5 workers.js asks');
{
  const T0 = clock;
  // Invalid asks dropped with note
  const bad = WK.cleanWorkerEntry({ id: 'w1', state: 'working', where: 'cloud', asks: 'yes' }, T0);
  ok(bad.entry && !('asks' in bad.entry) && bad.notes.some((n) => n.includes('dropped asks')), 'invalid asks dropped with note', bad);

  // Set asks on cloud worker inside 5 quiet minutes → written, key order after taken
  const s1 = WK.applyWorkersUpdate(null, { workers: [{ id: 'w1', state: 'sent', task: 'T-001', pass: true, at: iso(T0) }] }, T0);
  const s2 = WK.applyWorkersUpdate(s1.file, { workers: [{ id: 'w1', state: 'working', at: iso(T0 + MIN) }] }, T0 + MIN);
  const s3 = WK.applyWorkersUpdate(s2.file, { workers: [{ id: 'w1', state: 'working', asks: true, at: iso(T0 + 2 * MIN) }] }, T0 + 2 * MIN);
  ok(s3.write === true && s3.file.workers[0].asks === iso(T0 + 2 * MIN), 'working inside 5 quiet min setting asks is written', s3.file?.workers[0]);
  ok(JSON.stringify(Object.keys(s3.file.workers[0])) === JSON.stringify(['id', 'where', 'task', 'pass', 'sent', 'taken', 'asks', 'started', 'heard']), 'asks sits after taken in key order', Object.keys(s3.file.workers[0]));

  // Repeated asks: true does NOT move timestamp, and inside 5 quiet min writes nothing
  const s4 = WK.applyWorkersUpdate(s3.file, { workers: [{ id: 'w1', state: 'working', asks: true, at: iso(T0 + 3 * MIN) }] }, T0 + 3 * MIN);
  ok(s4.write === false && s4.file.workers[0].asks === iso(T0 + 2 * MIN), 'repeated asks: true inside 5 min does not write or move timestamp', s4);
  const s4b = WK.applyWorkersUpdate(s3.file, { workers: [{ id: 'w1', state: 'working', asks: true, at: iso(T0 + 10 * MIN) }] }, T0 + 10 * MIN);
  ok(s4b.write === true && s4b.file.workers[0].asks === iso(T0 + 2 * MIN), 'repeated asks: true after 5 min keeps original asks timestamp', s4b.file.workers[0]);

  // asks: false inside 5 quiet min removes asks and writes
  const s5 = WK.applyWorkersUpdate(s3.file, { workers: [{ id: 'w1', state: 'working', asks: false, at: iso(T0 + 3 * MIN) }] }, T0 + 3 * MIN);
  ok(s5.write === true && !('asks' in s5.file.workers[0]), 'asks: false inside 5 quiet min writes and removes asks', s5.file?.workers[0]);

  // End removes asks
  const sEnd = WK.applyWorkersUpdate(s3.file, { workers: [{ id: 'w1', state: 'finished', at: iso(T0 + 4 * MIN) }] }, T0 + 4 * MIN);
  ok(!('asks' in sEnd.file.workers[0]), 'ending removes asks', sEnd.file.workers[0]);

  // Sent again removes asks
  const sSent = WK.applyWorkersUpdate(s3.file, { workers: [{ id: 'w1', state: 'sent', at: iso(T0 + 4 * MIN) }] }, T0 + 4 * MIN);
  ok(!('asks' in sSent.file.workers[0]), 'state sent removes asks', sSent.file.workers[0]);

  // Where !== 'cloud' removes asks (and never sets it)
  const sHere = WK.applyWorkersUpdate(s3.file, { workers: [{ id: 'w1', state: 'working', where: 'here', asks: true, at: iso(T0 + 4 * MIN) }] }, T0 + 4 * MIN);
  ok(!('asks' in sHere.file.workers[0]), 'where !== cloud removes asks and refuses to set it', sHere.file.workers[0]);

  // validateWorkersFile reads asks back and drops damaged asks
  const vOk = WK.validateWorkersFile(JSON.stringify(s3.file));
  ok(vOk.ok && vOk.file.workers[0].asks === iso(T0 + 2 * MIN), 'validateWorkersFile keeps valid asks', vOk);
  const dmg = WK.validateWorkersFile(JSON.stringify({ v: 1, saved: iso(T0), workers: [{ id: 'w1', where: 'cloud', asks: 'not-a-time', started: iso(T0), heard: iso(T0) }], plans: [] }));
  ok(dmg.ok && !('asks' in dmg.file.workers[0]) && dmg.notes.some((n) => n.includes('dropped asks')), 'validateWorkersFile drops invalid asks with note', dmg);

  // Legacy file without asks stays byte-identical
  const legacy = JSON.stringify({ v: 1, saved: iso(T0), workers: [{ id: 'w0', where: 'cloud', task: 'T-001', started: iso(T0), heard: iso(T0) }], plans: [] });
  ok(JSON.stringify(WK.validateWorkersFile(legacy).file) === legacy, 'file without asks stays byte-identical');

  // passItemsOf adds asksAt ONLY when w.asks is present
  const items = WK.passItemsOf([
    { worker: s3.file.workers[0], harnessLabel: 'Claude Code', taskState: 'in-progress' },
    { worker: s5.file.workers[0], harnessLabel: 'Claude Code', taskState: 'in-progress' },
  ].map((x, i) => ({ ...x, worker: { ...x.worker, id: `w-${i}`, task: `T-00${i + 1}` } })), T0 + 4 * MIN);
  ok(items[0].asksAt === iso(T0 + 2 * MIN) && !('asksAt' in items[1]), 'passItemsOf adds asksAt only when present', items);
}

// ── §6 needs, pull-opened, routes, presence, glance ──────────────────────
section('§6 needs, pull-opened, routes, presence, glance');
{
  clock = Date.now();   // the presence route has this computer's own clock
  const P = await project('live-asks', [
    line('T-001', 'blocked', A),
    `- [ ] T-002 Merge me | status: in-review | by: ${A} | merge: you`,
  ]);
  const gh = makePassGithub({ now: () => clock });
  const r = gh.repo('ana-org/site');
  const t0 = clock - 10 * MIN;
  gh.setRef(r, 'heads/task/T-001', SHA(1));
  gh.setContent(r, '.curator/tickets/T-001.md', '# T-001 Blocked ask\n', SHA(1));
  gh.addPull(r, { number: 77, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude', 'pass-me'], created_at: iso(t0), updated_at: iso(t0) });
  const c1 = gh.addComment(r, 77, { body: 'Question (T-001): pick A or B?', user: 'ana-org', created_at: iso(t0 + MIN) });
  writeWorkers(D, P, 'claude-code', M, [
    { id: 'w-77', harness: 'claude-code', where: 'cloud', task: 'T-001', pass: true, sent: iso(t0), taken: iso(t0 + 30000), started: iso(t0), heard: iso(t0 + MIN) },
  ], iso(t0 + MIN));
  Comp.invalidatePresence();
  bind(gh);
  NeedsRouterMod.__setNeedsClockForTest(() => clock);

  const express = (await import('express')).default;
  const app = express();
  app.use(express.json());
  app.use('/api/memory', MemoryRouter);
  app.use('/api/needs', NeedsRouterMod.default);
  app.use('/api/presence', Comp.presenceRouter);
  const srv = await new Promise((res) => { const x = app.listen(0, '127.0.0.1', () => res(x)); });
  const base = `http://127.0.0.1:${srv.address().port}`;
  const req = async (p, opts) => {
    // The app's own page sends its Origin with a press.
    const res = await realFetch(base + p, opts && opts.method === 'PUT' ? { ...opts, headers: { ...opts.headers, origin: base } } : opts);
    return { status: res.status, body: await res.json() };
  };

  try {
    // POST …/tasks/github discovers the question → changed: true
    const post1 = await req(`/api/memory/${D}/${P}/tasks/github`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass: true }),
    });
    ok(post1.status === 200 && post1.body.changed === true && post1.body.pass.tasks[0]?.asks === true, 'POST tasks/github reports changed: true when question arrives', post1.body);

    // GET …/tasks carries passAsks
    const tasks1 = await req(`/api/memory/${D}/${P}/tasks`);
    ok(tasks1.status === 200 && Array.isArray(tasks1.body.passAsks) && tasks1.body.passAsks.length === 1 && tasks1.body.passAsks[0].q === `c${c1.id}`, 'GET tasks carries passAsks', tasks1.body.passAsks);

    // GET /api/needs: one asks row, NO blocked twin for T-001, merge row for T-002 kept
    const needs1 = await req('/api/needs');
    const asksRow = needs1.body.rows.find((x) => x.kind === 'asks' && x.task === 'T-001');
    const tasksRow = needs1.body.rows.find((x) => x.kind === 'tasks' && x.project === P);
    ok(asksRow && asksRow.key === `asks:${D}/${P}:T-001` && asksRow.title === 'T-001 waits for your answer' && asksRow.fix.label === 'Open #77', 'readNeedsRows emits asks row', asksRow);
    ok(tasksRow && tasksRow.tasks.length === 1 && tasksRow.tasks[0].id === 'T-002' && tasksRow.tasks[0].why === 'merge', 'blocked T-001 omitted from tasks row while merge T-002 stays', tasksRow);

    // Presence marks cloud worker with asks: true
    Comp.invalidatePresence();
    const pres = await req('/api/presence');
    const wItem = pres.body.workers?.items?.find((w) => w.id === 'w-77');
    ok(wItem && wItem.asks === true, 'presence finalizePresence marks open cloud worker with asks: true', wItem);

    // Glance includes asks row with projects/now target
    const gl = await Glance.glance(clock);
    const glAsk = gl.needs.find((n) => n.key === `asks:${D}/${P}:T-001`);
    ok(glAsk && glAsk.target.view === 'projects' && glAsk.target.tab === 'now' && glAsk.target.task === 'T-001', 'glance maps asks row to projects/now target', glAsk);

    // PUT /api/needs/opened validation
    const bad1 = await req('/api/needs/opened', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ domain: D, project: P, task: 'T-001', asks: false }) });
    const bad2 = await req('/api/needs/opened', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ domain: D, project: P, task: 'T-001', asks: true, extra: 1 }) });
    ok(bad1.status === 400 && bad2.status === 400, 'PUT /opened refuses asks !== true and extra keys', { bad1, bad2 });

    // PUT /api/needs/opened for task without question → noted: false
    const none = await req('/api/needs/opened', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ domain: D, project: P, task: 'T-002', asks: true }) });
    ok(none.status === 200 && none.body.noted === false, 'PUT /opened without question → noted: false', none.body);

    // PUT /api/needs/opened for T-001 → noted: true → calm (opened: { at })
    const noted = await req('/api/needs/opened', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ domain: D, project: P, task: 'T-001', asks: true }) });
    ok(noted.status === 200 && noted.body.noted === true, 'PUT /opened notes waiting question', noted.body);
    const needs2 = await req('/api/needs');
    const calmRow = needs2.body.rows.find((x) => x.kind === 'asks' && x.task === 'T-001');
    const tasks2 = await req(`/api/memory/${D}/${P}/tasks`);
    ok(calmRow?.opened?.at && !calmRow.news && tasks2.body.passAsks[0]?.opened?.at && !tasks2.body.passAsks[0].news, 'opened question turns calm on /needs and /tasks', { calmRow, passAsks: tasks2.body.passAsks });

    // New question on same PR wakes it (news: true)
    clock += C.PASS_PAUSE_MS + 2000;
    gh.addComment(r, 77, { body: 'Question (T-001): follow-up?', user: 'ana-org', created_at: iso(clock) });
    const post2 = await req(`/api/memory/${D}/${P}/tasks/github`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass: true }),
    });
    ok(post2.body.changed === true, 'new question on same PR counts as changed: true', post2.body);
    const needs3 = await req('/api/needs');
    const wakeRow = needs3.body.rows.find((x) => x.kind === 'asks' && x.task === 'T-001');
    const tasks3 = await req(`/api/memory/${D}/${P}/tasks`);
    ok(wakeRow?.news === true && !wakeRow.opened && tasks3.body.passAsks[0]?.news === true, 'new question wakes opened record with news: true', { wakeRow, passAsks: tasks3.body.passAsks });

    // Pure askOpenedOn: label becoming known comment is NOT news
    const lblRec = { at: iso(clock - MIN), pr: '77', head: null, review: '', clash: false, closed: false };
    const fromLabel = PO.askOpenedOn('c999', lblRec, clock);
    ok(fromLabel.opened && !fromLabel.openedNews, 'label becoming a known comment is not news', fromLabel);
    // A NEW question without a comment's number (the label alone, an agent's report) is news when it was asked after the Open.
    const later = iso(clock - MIN + 20000); const earlier = iso(clock - 5 * MIN);
    ok(PO.askOpenedOn('', lblRec, clock, later).openedNews === true && PO.askOpenedOn('', { ...lblRec, head: 'c10' }, clock, later).openedNews === true && PO.askOpenedOn('c20', lblRec, clock, later).openedNews === true,
      'asked after the person opened, no number to compare: news', [PO.askOpenedOn('', lblRec, clock, later), PO.askOpenedOn('', { ...lblRec, head: 'c10' }, clock, later), PO.askOpenedOn('c20', lblRec, clock, later)]);
    ok(PO.askOpenedOn('', lblRec, clock, earlier).opened && PO.askOpenedOn('c999', lblRec, clock, earlier).opened && PO.askOpenedOn('', lblRec, clock, null).opened && PO.askOpenedOn('c10', { ...lblRec, head: 'c10' }, clock, later).opened,
      'CONTROL: the question that was opened (asked before the Open, or the same number) stays quiet');
    const viaList = PO.withAskOpened('zz', 'yy', [{ id: 'T-009', since: later, pr: null, url: null, q: '' }], clock, new Map([['zz/yy', new Map([['ask:T-009', lblRec]])]]));
    ok(viaList[0].news === true && !viaList[0].opened, 'withAskOpened hands the question\'s time on', viaList);
    const expired = PO.askOpenedOn('c999', lblRec, clock + PO.OPENED_FOR_MS + 1000);
    ok(Object.keys(expired).length === 0, 'askOpenedOn expires after OPENED_FOR_MS', expired);
  } finally {
    await new Promise((res) => srv.close(res));
  }
}

// ── §7 stuck tasks: order mismatch, unchecked border, organisation, needs ─
section('§7 stuck tasks, unchecked border, organisation, needs & routes');
{
  // Pure stuckRows: valid entries vs unknown `what` dropped
  const sr = NS.stuckRows([
    { domain: D, project: 'p1', id: 'T-001', what: 'order', pr: 10 },
    { domain: D, project: 'p1', id: 'T-002', what: 'unchecked', pr: 11 },
    { domain: D, project: 'p1', id: 'T-003', what: 'other', pr: 12 },
    { domain: D, project: 'p1', id: 'T-004', what: null, pr: 13 },
  ]);
  ok(sr.length === 2
    && sr[0].kind === 'stuck' && sr[0].key === `stuck:${D}/p1:T-001` && sr[0].title === 'T-001 was not taken' && sr[0].fix.kind === 'tasks' && sr[0].fix.label === 'Review…'
    && sr[1].kind === 'stuck' && sr[1].key === `stuck:${D}/p1:T-002` && sr[1].title === 'T-002 was not checked',
  'stuckRows maps order/unchecked and drops other what', sr);

  // Pure placeTasks: unchecked border (3 h: no; 3 h + 1 s: yes) & all conditions
  const NOW = Date.parse('2026-12-28T18:00:00.000Z');
  const placeOne = ({ labels = ['pass-claude'], draft = false, claimed = true, ageMs = C.CHECK_LATE_MS + 1000, comments = null, board = [], sent = new Map() } = {}) => C.placeTasks({
    pulls: [{ number: 10, sameRepo: true, branch: 'task/T-001', labels, draft, createdAt: iso(NOW - ageMs - MIN), updatedAt: iso(NOW - ageMs) }],
    taskRefs: [{ name: 'task/T-001', sha: SHA(1) }],
    claimRefs: claimed ? [{ name: 'claim/T-001-1', sha: SHA(2) }] : [],
    orders: new Map([['T-001', true]]),
    creations: claimed ? new Map([['claim/T-001-1', NOW - ageMs - MIN]]) : new Map(),
    talk: comments ? new Map([['T-001', { comments }]]) : null,
    owner: 'ana-org',
    board,
    sent,
    now: NOW,
  });

  const at3h = placeOne({ ageMs: C.CHECK_LATE_MS, draft: false });
  ok(at3h.ok && at3h.tasks[0].place === 'cloud' && !at3h.tasks[0].unchecked && at3h.stuck.size === 0, 'unchecked at exact 3 h border → no', at3h);
  const past3h = placeOne({ ageMs: C.CHECK_LATE_MS + 1000, draft: false });
  ok(past3h.ok && past3h.tasks[0].place === 'cloud' && past3h.tasks[0].unchecked === true && past3h.stuck.get('T-001')?.what === 'unchecked' && past3h.stuck.get('T-001')?.pr === 10,
    'unchecked at 3 h + 1 s (ready, no check label) → yes', past3h);
  const checkLblDraft = placeOne({ labels: ['pass-check-codex'], draft: true });
  ok(checkLblDraft.ok && checkLblDraft.tasks[0].unchecked === true && checkLblDraft.stuck.get('T-001')?.what === 'unchecked',
    'unchecked with check label even when draft → yes', checkLblDraft);
  const draftNoCheck = placeOne({ labels: ['pass-claude'], draft: true });
  ok(draftNoCheck.ok && draftNoCheck.tasks[0].place === 'cloud' && !draftNoCheck.tasks[0].unchecked && draftNoCheck.stuck.size === 0,
    'draft without check label → not unchecked', draftNoCheck);
  const untaken = placeOne({ claimed: false, draft: false });
  ok(untaken.ok && !untaken.tasks[0].unchecked && untaken.stuck.size === 0, 'untaken → not unchecked', untaken);
  const anew = placeOne({ claimed: false, draft: false, sent: new Map([['T-001', NOW - MIN]]) });
  ok(anew.ok && anew.tasks[0].place === 'cloud' && !anew.tasks[0].unchecked && anew.stuck.size === 0, 'sent again a minute ago on an old pull request, taken by nobody yet → not unchecked', anew);
  for (const [lbl, extra] of [
    ['pass-changes', { labels: ['pass-claude', 'pass-changes'], draft: false }],
    ['pass-checked', { labels: ['pass-claude', 'pass-checked'], draft: false }],
    ['pass-me', { labels: ['pass-claude', 'pass-me'], draft: false }],
    ['pass-here', { labels: ['pass-claude', 'pass-here'], draft: false }],
  ]) {
    const r = placeOne(extra);
    ok(r.ok && !r.tasks[0].unchecked && r.stuck.size === 0, `with ${lbl} → not unchecked`, r);
  }
  // Board loop turning cloud/not-taken into 'here' removes id from stuck
  const toHere = placeOne({ draft: false, board: [{ id: 'T-001', state: 'in-progress', by: A, since: NOW - MIN }] });
  ok(toHere.ok && toHere.tasks[0].place === 'here' && toHere.stuck.size === 0, 'board in-progress turning row into here clears stuck', toHere);

  // Organisation repository → unknown, why 'organisation', nothing leaks
  {
    const Porg = await project('org-repo', [line('T-001', 'todo')]);
    const gh = makePassGithub({ now: () => clock });
    const r = gh.repo('ana-org/site', { organisation: true });
    gh.setRef(r, 'heads/task/T-001', SHA(1));
    gh.setContent(r, '.curator/tickets/T-001.md', '# T-001 Org\n', SHA(1));
    gh.addPull(r, { number: 99, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude', 'pass-me'], created_at: iso(clock - 10 * MIN), updated_at: iso(clock - 10 * MIN) });
    gh.addComment(r, 99, { body: `Question (T-001): secret ${TOKEN}`, user: 'ana-org', created_at: iso(clock - 9 * MIN) });
    bind(gh);
    const res = await C.checkPass(D, Porg, { pressed: true });
    const blob = JSON.stringify({ res, asks: C.asksOf(D, Porg), stuck: C.stuckOf(D, Porg) });
    ok(res.state === 'unknown' && res.why === 'organisation' && res.tasks.length === 0 && C.asksOf(D, Porg).length === 0 && C.stuckOf(D, Porg).length === 0 && !blob.includes(TOKEN),
      'organisation repo → unknown (organisation), nothing leaks', res);
  }

  // Whole look + routes + readNeedsRows: order mismatch (also after Answer), unchecked, blocked twin kept for stuck
  {
    clock = Date.now();
    const P = await project('stuck-live', [
      line('T-001', 'blocked', A),
      line('T-002', 'in-progress', A),
      line('T-003', 'in-progress', A),
    ]);
    const gh = makePassGithub({ now: () => clock });
    const r = gh.repo('ana-org/site');
    const tOld = clock - C.CHECK_LATE_MS - 5 * MIN;
    const tRecent = clock - 10 * MIN;
    for (const [id, n] of [['T-001', 1], ['T-002', 2], ['T-003', 3]]) {
      gh.setRef(r, `heads/task/${id}`, SHA(n));
      gh.setContent(r, `.curator/tickets/${id}.md`, `# ${id} Task\n`, SHA(n));
    }
    gh.setRef(r, 'heads/claim/T-002-1', SHA(22));
    gh.addActivity(r, { ref: 'claim/T-002-1', timestamp: tOld - MIN, activity_type: 'branch_creation' });

    // T-001: order mismatch + newer owner Answer → still not-taken, order: true, in stuckOf, not in asksOf
    gh.addPull(r, { number: 81, branch: 'task/T-001', headSha: SHA(1), labels: ['pass-claude', 'pass-me'], created_at: iso(tRecent), updated_at: iso(tRecent) });
    gh.addComment(r, 81, { body: 'Order does not match (T-001): extra file', user: 'ana-org', created_at: iso(tRecent + MIN) });
    gh.addComment(r, 81, { body: 'Answer: go ahead anyway', user: 'ana-org', created_at: iso(tRecent + 2 * MIN) });
    // T-002: taken, ready (draft: false), >3 h old → cloud, unchecked: true, in stuckOf
    const pr2 = gh.addPull(r, { number: 82, branch: 'task/T-002', headSha: SHA(2), labels: ['pass-claude'], draft: false, created_at: iso(tOld - MIN), updated_at: iso(tOld) });
    // T-003: normal question → in asksOf
    gh.addPull(r, { number: 83, branch: 'task/T-003', headSha: SHA(3), labels: ['pass-claude', 'pass-me'], created_at: iso(tRecent), updated_at: iso(tRecent) });
    gh.addComment(r, 83, { body: 'Question (T-003): which colour?', user: 'ana-org', created_at: iso(tRecent + MIN) });

    writeWorkers(D, P, 'claude-code', M, [
      { id: 'w-81', harness: 'claude-code', where: 'cloud', task: 'T-001', pass: true, sent: iso(tRecent), started: iso(tRecent), heard: iso(tRecent + MIN) },
      { id: 'w-82', harness: 'claude-code', where: 'cloud', task: 'T-002', pass: true, sent: iso(tOld - MIN), taken: iso(tOld), started: iso(tOld - MIN), heard: iso(tOld) },
      { id: 'w-83', harness: 'claude-code', where: 'cloud', task: 'T-003', pass: true, sent: iso(tRecent), started: iso(tRecent), heard: iso(tRecent + MIN) },
    ], iso(tRecent + MIN));
    Comp.invalidatePresence();
    bind(gh);
    NeedsRouterMod.__setNeedsClockForTest(() => clock);

    const express = (await import('express')).default;
    const app = express();
    app.use(express.json());
    app.use('/api/memory', MemoryRouter);
    app.use('/api/needs', NeedsRouterMod.default);
    const srv = await new Promise((res) => { const x = app.listen(0, '127.0.0.1', () => res(x)); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const req = async (p, opts) => {
      const res = await realFetch(base + p, opts);
      return { status: res.status, body: await res.json() };
    };

    try {
      const post1 = await req(`/api/memory/${D}/${P}/tasks/github`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass: true }),
      });
      const t1 = post1.body.pass.tasks.find((t) => t.id === 'T-001');
      const t2 = post1.body.pass.tasks.find((t) => t.id === 'T-002');
      ok(post1.status === 200 && post1.body.changed === true, 'POST tasks/github reports changed: true on stuck arrival', post1.body);
      ok(t1 && t1.place === 'not-taken' && t1.order === true && !t1.asks, 'order mismatch (also after Answer) → not-taken, order: true', t1);
      ok(t2 && t2.place === 'cloud' && t2.unchecked === true, 'unchecked >3 h → cloud, unchecked: true', t2);
      ok(C.asksOf(D, P).map((a) => a.id).join(',') === 'T-003', 'order mismatch not in asksOf', C.asksOf(D, P));
      ok(JSON.stringify(C.stuckOf(D, P)) === JSON.stringify([{ id: 'T-001', what: 'order', pr: 81 }, { id: 'T-002', what: 'unchecked', pr: 82 }]), 'stuckOf returns order and unchecked sorted', C.stuckOf(D, P));
      ok(C.stuckOf(D, P, { tasks: [{ id: 'T-001', state: 'merged' }], items: [{ task: 'T-002', place: 'here' }] }).length === 0, 'stuckOf excludes done tasks and place: here items');

      const tasks1 = await req(`/api/memory/${D}/${P}/tasks`);
      ok(tasks1.status === 200 && Array.isArray(tasks1.body.passStuck) && tasks1.body.passStuck.length === 2, 'GET tasks carries passStuck', tasks1.body.passStuck);

      const rows = await NS.readNeedsRows(clock);
      const asksIdx = rows.findIndex((x) => x.kind === 'asks' && x.task === 'T-003');
      const stuck1 = rows.filter((x) => x.kind === 'stuck' && x.task === 'T-001');
      const stuck2 = rows.filter((x) => x.kind === 'stuck' && x.task === 'T-002');
      const stuck1Idx = rows.findIndex((x) => x.kind === 'stuck' && x.task === 'T-001');
      const tasksRow = rows.find((x) => x.kind === 'tasks' && x.project === P);
      ok(stuck1.length === 1 && stuck1[0].title === 'T-001 was not taken' && stuck1[0].what === 'order' && stuck1[0].pr === 81, 'readNeedsRows holds stuck order row once', stuck1);
      ok(stuck2.length === 1 && stuck2[0].title === 'T-002 was not checked' && stuck2[0].what === 'unchecked' && stuck2[0].pr === 82, 'readNeedsRows holds stuck unchecked row once', stuck2);
      ok(asksIdx >= 0 && stuck1Idx === asksIdx + 1, 'readNeedsRows places stuck right after asks', { asksIdx, stuck1Idx });
      ok(!(tasksRow && tasksRow.tasks.some((t) => t.id === 'T-001')), 'an order that does not match: its blocked twin is left out, one row for one matter', tasksRow);

      // Clearing unchecked makes POST tasks/github report changed: true via asksKey
      pr2.updated_at = iso(clock);
      clock += C.PASS_PAUSE_MS + 1000;
      const post2 = await req(`/api/memory/${D}/${P}/tasks/github`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass: true }),
      });
      ok(post2.body.changed === true && C.stuckOf(D, P).length === 1, 'clearing stuck task triggers changed: true', { changed: post2.body.changed, stuck: C.stuckOf(D, P) });

      // askedProjects() includes a project with only stuck tasks and no asks
      gh.addComment(r, 83, { body: 'Answer: blue', user: 'ana-org', created_at: iso(clock) });
      clock += C.PASS_PAUSE_MS + 1000;
      await C.checkPass(D, P, { pressed: true });
      ok(C.asksOf(D, P).length === 0 && C.stuckOf(D, P).length === 1 && C.askedProjects().some((x) => x.domain === D && x.project === P),
        'askedProjects() returns project with only stuck tasks', { asks: C.asksOf(D, P), stuck: C.stuckOf(D, P) });
    } finally {
      await new Promise((res) => srv.close(res));
    }
  }
}

done('pass asks');
process.exit(0);
