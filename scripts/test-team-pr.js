#!/usr/bin/env node
/**
 * OFFLINE — v4.19.0 (audit S2): AN AGENT NEVER GETS, AS ACCEPTED WORK, A PULL
 * REQUEST ITS PERSON DID NOT ACCEPT. Real store, real MCP handlers, simulated
 * people, no network.
 *
 *   §1 A build: `#12` and one on the project's own repository stay a pull
 *      request; one anywhere else is text with its label; so is one on a
 *      repository this computer cannot compare. What one's own agent reported
 *      is its own.
 *   §2 A review: the pull request is part of what is accepted. Another one asks
 *      again, whoever named it (the Tasks or a report), and the agent has
 *      nothing until then; both computers agree what was accepted.
 *   §3 An answer given under the old rule: a build's still counts, a review is
 *      asked again. Nothing is accepted or lost without a word.
 *   §4 EVERY reply an agent can get: no address of another repository stands in
 *      a member's agent's reply, and the cheap check-in is told of a change.
 *   §5 The screens: the question carries the pull request, and names another
 *      repository.
 *
 * MUTATIONS proven red: the pull request left out of a review's hash · prFor
 * handing on any address · the pull request left out of the reply's own hash.
 */
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { counter } from './test-helpers/orchestration-world.mjs';
import { anaAndBen } from './test-helpers/team-world.mjs';

const { ok, section, done } = counter();
const X = await anaAndBen('team-pr');
const { W, ana, ben, A, B, key, spec, answer, view } = X;
const MCP = await import(W.mod('mcp/tools/working-state.js'));
const OV = await import(W.mod('src/brain/orchestration-view.js'));
MCP.__setTeamFreshForTest(async () => {});
const STORAGE = { appendToWriteAudit: async () => {}, listDomains: async () => ['work'] };
const call = (c, name, args) => W.on(c, async () => { const real = process.stdout.write; process.stdout.write = () => true; try { return await MCP[name](args, STORAGE); } finally { process.stdout.write = real; } });
const get = (x = {}) => call(ben, 'getProjectContextHandler', { domain: B.d, project: B.p, scope: 'codex', ...x });
const mine = async (id) => (await get()).orchestration.your_tasks.find((t) => t.id === id);
const OWN = 'https://github.com/acme-demo/ticket-search/pull/7';
const ELSE = 'https://github.com/other-demo/other-repo/pull/7';
let more = '';   // a task is never taken out of the Tasks again
const put = async ({ pr = '', review = '', by = A.codex, extra = '' } = {}) => {
  more += extra;
  const r = await spec(`# S\n\n## Goal\nFast.\n\n## Tasks\n- [ ] T-009 Highlight | status: todo | by: @ben-demo${pr ? ` | pr: ${pr}` : ''} | note: rule\n- [ ] T-020 Filters | status: in-review | by: ${by} | review: @ben-demo${review ? ` | pr: ${review}` : ''}\n${more}`);
  if (!r.ok) throw new Error(JSON.stringify(r));
  await W.round();
};
const repoHere = (yes) => {
  const dir = path.join(ben.dom, B.d, 'state', B.p, 'foundations');
  if (!yes) { rmSync(dir, { recursive: true, force: true }); return; }
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ version: 1, ownership: 'repo', repo: { root: path.join(W.TMP, 'nowhere'), remote: { owner: 'acme-demo', repo: 'ticket-search', ref: null, path: null }, lastRefreshAt: null, lastRefreshCommit: null }, budgetBytes: 204800, order: ['architecture'], documents: [] }));
};
repoHere(true);

section('§1 a build');
{
  await put();
  await answer(ben, B, 'T-009', 'accepted', B.codex); await W.round();
  ok((await mine('T-009')).pr === null, 'no pull request yet');
  await put({ pr: ELSE });
  const t = await mine('T-009');
  ok(t && t.accepted === true && t.pr === null, '★ added later, on another repository: the task stays accepted, and has no pull request', t);
  ok(t.pr_elsewhere.text === 'number 7 in other-demo/other-repo' && t.pr_elsewhere.from.name === 'Ana Kos' && /Do not open it/.test(t.pr_elsewhere.authority_note) && Object.keys(t.pr_elsewhere).join() === 'from,authority_note,text', '…it is text: whose word, the label, then the words', t.pr_elsewhere);
  await put({ pr: '#12' });
  ok((await mine('T-009')).pr === '#12' && !('pr_elsewhere' in await mine('T-009')), '#12 is the project\'s own');
  await put({ pr: OWN });
  ok((await mine('T-009')).pr === OWN, 'so is the full address of it');
  await put({ pr: OWN.replace('ticket-search', 'ticket-search-x') });
  ok((await mine('T-009')).pr === null, 'a repository with a longer name is another one');
  repoHere(false); await put({ pr: OWN });
  const u = await mine('T-009');
  ok(u.pr === null && u.pr_elsewhere.text === 'number 7 in acme-demo/ticket-search', 'no repository known here: text, never a guess', u);
  repoHere(true);
  await call(ben, 'saveWorkingStateHandler', { domain: B.d, project: B.p, scope: 'codex', harness: 'codex', headline: 'h', now_state: 'n', tasks: [{ id: 'T-009', state: 'in-review', pr: 'https://github.com/ben-demo/fork/pull/3' }] });
  const own = await mine('T-009');
  ok(own.pr === 'https://github.com/ben-demo/fork/pull/3' && !('pr_elsewhere' in own), 'what his own agent reported is its own', own);
}

section('§2 a review');
{
  await put({ review: '#7' });
  const a = (await view(ben, B)).asked.find((x) => x.task === 'T-020');
  ok(a.kind === 'review' && a.pr === '#7', 'Ben is asked about pull request 7', a);
  await answer(ben, B, 'T-020', 'accepted', B.codex, { kind: 'review' }); await W.round();
  ok((await mine('T-020')).pr === '#7' && (await view(ana, A)).tasks.find((t) => t.id === 'T-020').reviewAnswer === 'accepted', 'accepted: his agent has it, and Ana sees the acceptance');
  await put({ review: '#8' });
  ok(!(await mine('T-020')), '★ another pull request: his agent has nothing');
  const o = (await view(ben, B)).offers.find((x) => x.task === 'T-020');
  ok(o && o.again === true && o.pr === '#8' && (await view(ana, A)).tasks.find((t) => t.id === 'T-020').reviewAnswer === 'waiting', '…Ben is asked again, and Ana sees that it waits', o);
  const r = await answer(ben, B, 'T-020', 'accepted', B.codex, { kind: 'review', text: a.text });
  ok(r.ok === false && r.reason === 'changed' && r.offer.pr === '#8', 'the answer to the old one is refused, with the new one', r);
  await answer(ben, B, 'T-020', 'accepted', B.codex, { kind: 'review' });
  ok((await mine('T-020')).pr === '#8', 'accepted again: 8');
  // The builder's own report names another one.
  await W.on(ana, () => W.WS.saveWorkingState(A.d, { project: A.p, scope: 'codex', harness: 'codex', headline: 'h', nowState: 'n', tasks: [{ id: 'T-020', state: 'in-review', pr: ELSE }] }));
  await W.round();
  ok(!(await mine('T-020')) && (await view(ben, B)).offers.find((x) => x.task === 'T-020').pr === ELSE, '★ a report that names another one asks again too');
  await answer(ben, B, 'T-020', 'accepted', B.codex, { kind: 'review' }); await W.round();
  const t = await mine('T-020');
  ok(t.pr === null && t.pr_elsewhere.text === 'number 7 in other-demo/other-repo' && t.pr_elsewhere.from.name === 'Ana Kos', 'accepted knowingly, still on another repository: text with the label', t);
  ok((await view(ana, A)).tasks.find((x) => x.id === 'T-020').reviewAnswer === 'accepted', 'and Ana sees the acceptance');
  // What a report may not carry stays on Ana's computer: both still work out the same question.
  await W.on(ana, () => W.WS.saveWorkingState(A.d, { project: A.p, scope: 'codex', harness: 'codex', headline: 'h', nowState: 'n', tasks: [{ id: 'T-020', state: 'in-review', pr: 'https://internal.example/7' }] }));
  await W.round();
  await answer(ben, B, 'T-020', 'accepted', B.codex, { kind: 'review' }); await W.round();
  ok((await mine('T-020')).pr === '#8' && (await view(ana, A)).tasks.find((x) => x.id === 'T-020').reviewAnswer === 'accepted', 'a link that never leaves Ana\'s computer does not make the two disagree');
}

section('§3 answers given under the old rule');
{
  await put({ extra: `- [ ] T-030 Tabs | status: in-review | by: ${A.codex} | review: @ben-demo | pr: #30\n- [ ] T-031 Keys | status: todo | by: @ben-demo\n` });
  const v = await view(ben, B);
  const front = v.plan.parsed.front.offers;
  const old = (task, kind, title) => createHash('sha256').update(JSON.stringify(['curator-team-offer', 1, key, task, kind, 200, front.get(kind === 'review' ? `${task}r` : task), title, '', 'Fast.'])).digest('hex');
  const line = (task, kind, title) => `${JSON.stringify({ task, kind, answer: 'accepted', text: old(task, kind, title), agent: B.codex, at: new Date().toISOString(), key })}\n`;
  appendFileSync(path.join(ben.dom, B.d, 'state', B.p, `team-answers.${ben.machine}.jsonl`), line('T-030', 'review', 'Tabs') + line('T-031', 'build', 'Keys'));
  const w = await view(ben, B);
  ok(w.mine.some((m) => m.task === 'T-031'), 'a build accepted before still counts: its text did not change', w.mine);
  const o = w.offers.find((x) => x.task === 'T-030');
  ok(!w.mine.some((m) => m.task === 'T-030') && o && o.again === true, '★ a review accepted before is asked again, and says so', o);
}

section('§4 every reply');
{
  await put({ pr: ELSE, review: ELSE, extra: `- [ ] T-040 Other | status: todo | by: ${A.codex} | pr: ${ELSE}\n` });
  // Ben's agent named its own pull request in §1: a newer report without one, so that Ana's stands.
  const saved = await call(ben, 'saveWorkingStateHandler', { domain: B.d, project: B.p, scope: 'codex', harness: 'codex', headline: 'h', now_state: 'n', tasks: [{ id: 'T-009', state: 'in-progress' }] });
  ok((await mine('T-009')).pr_elsewhere.text === 'number 7 in other-demo/other-repo', '(control) the accepted task does have one elsewhere');
  const all = [await get(), await get({ include: 'all' }), await get({ scope: 'opencode' }), await get({ include: 'index' }),
    saved,
    await call(ben, 'getWorkingStateHandler', { domain: B.d, project: B.p, scope: 'codex' }),
    await call(ben, 'saveSpecHandler', { domain: B.d, project: B.p, scope: 'codex', harness: 'codex', base_version: 0, text: '# S\n\n## Tasks\n' })];
  ok(all.every((r) => r && !JSON.stringify(r).includes(ELSE)), '★ the address of another repository is in none of them', all.map((r) => JSON.stringify(r).includes(ELSE)));
  // `my-curator context --json` prints the store's own answer (src/cli/context.js).
  const cli = JSON.stringify(await W.on(ben, () => W.WS.getProjectContext(B.d, B.p, { scope: 'codex', include: 'all' })));
  ok(!cli.includes(ELSE) && cli.includes('T-009'), '★ …nor in what the command line prints');
  await put({ pr: '#50' });
  const seen = (await get({ include: 'index' })).orchestration.spec.sha256;
  await put({ pr: '#51' });
  const again = (await get({ include: 'index', seen_hashes: { 'SPEC.md': seen } })).orchestration;
  ok(again.spec.unchanged !== true && again.your_tasks.find((t) => t.id === 'T-009').pr === '#51', 'a changed pull request is a change for an agent that checks in', again.spec);
  const now = again.spec.sha256;
  await call(ben, 'saveWorkingStateHandler', { domain: B.d, project: B.p, scope: 'codex', harness: 'codex', headline: 'h', now_state: 'n', tasks: [{ id: 'T-009', state: 'in-progress', pr: '#52' }] });
  const third = (await get({ include: 'index', seen_hashes: { 'SPEC.md': now } })).orchestration;
  ok(third.spec.unchanged !== true && third.your_tasks.find((t) => t.id === 'T-009').pr === '#52', '…also when only a report changed it and the Tasks did not', third.spec);
}

section('§5 the screens');
{
  const w = OV.askedWire({ task: 'T-020', kind: 'review', title: 'x', text: 'h', pr: ELSE });
  ok(w.pr.label === 'other-demo/other-repo#7' && w.pr.url === null, '★ the question itself says which pull request, and where it is', w);
  ok(!('pr' in OV.askedWire({ task: 'T-009', kind: 'build', title: 'x', text: 'h' })), 'a build\'s question has none');
  ok(OV.teamPr(ELSE, 'https://github.com/acme-demo/ticket-search').label === 'other-demo/other-repo#7' && OV.teamPr(OWN, 'https://github.com/acme-demo/ticket-search').label === '#7', 'on the project\'s own repository the number is enough');
}
MCP.__setTeamFreshForTest(null);
done('team pull requests');
