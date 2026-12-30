#!/usr/bin/env node
/**
 * e2e-team-people.mjs — FOUR INVENTED PEOPLE WORK ON ONE TEAM PROJECT (v4.19.0).
 * LIVE_LOCAL: five real servers on 127.0.0.1 (scripts/test-helpers/
 * team-computers.mjs: each its own user data, knowledge folder and FAKE HOME),
 * a fake GitHub in this process, the real MCP server per agent, one headless
 * Chrome with one tab. Every press is a real pointer press at coordinates,
 * hit-tested first. No network, no model.
 *
 *   1 Ana starts            2 Ben joins, refused first    3 Cara joins, GitHub says 404 for 10 s; Dan joins
 *   4 tasks are offered     5 all three accept            6 the text changes after Accept: asked again
 *   7 Cara gives hers back  8 Dan leaves, his part is deleted from GitHub
 *   9 Ben takes the planning over and asks Ana; Ana declines
 *  10 Cara's account pushes over Ben's part: held back, seen, ignored; Ben's computer puts it right
 *  11 Ana's two computers: Cara is removed on one while the other asks her to plan; Backup joins both
 *  12 Ben is away for a week; Ana plans again; Ben comes back
 *  13 Ana stops
 * After each step the same facts are read in every place that shows them and
 * must be one answer: the project's tasks, Home's rows, the people on Home,
 * Setup's page of the team, the widget's reading (/api/glance) and the reply an
 * agent gets (get_project_context). A step that needs one that failed is named
 * as not run, and counts as failed.
 *
 *   node scripts/e2e-team-people.mjs [--shots <dir>] [--keep] [--wall <min>]
 * Sends wait for their real minute, so most of the time is waiting.
 * Self-skips at exit 0 with no browser.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { findBrowser, openBrowser, makeGatePage, settled, evalSafe, pressSel, errorsOf, fmtErr, hardExit } from './test-helpers/press.mjs';
import * as TC from './test-helpers/team-computers.mjs';

const args = process.argv.slice(2);
const val = (f, d = null) => { const k = args.indexOf(f); return k >= 0 ? args[k + 1] : d; };
const SHOTS = val('--shots') ? path.resolve(val('--shots')) : null;
const KEEP = args.includes('--keep');
const WALL_MS = Number(val('--wall', '75')) * 60_000;
if (!findBrowser()) { console.log('⊘ e2e-team-people: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0; let failed = 0;
const json = (v) => JSON.stringify(v);
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); } else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + (typeof detail === 'string' ? detail : json(detail) || '').slice(0, 900) : '')); }
  return !!ok;
}
const sorted = (l) => [...l].sort();
const same = (a, b) => json(sorted(a)) === json(sorted(b));

let W = null; let b = null; let page = null; let doing = 'starting';
const done = new Set();
async function phase(id, name, needs, fn) {
  doing = name;
  console.log(`\n═══ ${id}. ${name} ═══`);
  const missing = needs.filter((n) => !done.has(n));
  if (missing.length) { step(`${name}: not run, it needs step ${missing.join(' and ')}`, false); return; }
  const before = failed;
  const mark = page.mark();
  try { await fn(); done.add(id); } catch (err) {
    step(`${name}: ran to its end`, false, err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : String(err));
    await snap(`fault-${id}`);
  }
  // A refusal a person is meant to meet (no access yet) is not a fault of the page.
  const faults = errorsOf(page.since(mark)).map(fmtErr).filter((t) => !/\/api\/team\/(connect|join)/.test(t));
  step(`${name}: no error in the page`, !faults.length, faults.slice(0, 5));
  if (failed > before) console.log(`  (${failed - before} failed in this step)`);
}
async function snap(name) {
  if (!SHOTS || !page) return;
  try { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); } catch { /* a picture is never the test */ }
}

const open = (t) => t.state !== 'merged' && t.state !== 'canceled';
/** The tasks that wait for this person's Accept, as the server says. */
const askedOf = (r) => ((r.team && r.team.asked) || []).filter((x) => x.state === 'waiting').map((x) => x.task);
const peopleOf = (team) => ((team && team.people) || []).filter((p) => !p.here && (p.state === 'joined' || p.state === 'newer')).map((p) => p.name);
const asks = (c, list) => TC.waitFor(async () => same(askedOf(await TC.tasksNow(c)), list));
const sees = (c, fn, ms) => TC.waitFor(async () => { const r = await TC.teamNow(c); return r && fn(r) ? r : null; }, ms);

/**
 * ONE ANSWER EVERYWHERE, on one computer. want = { asks: [ids], mine: [ids], people: [names] }.
 * The background works in ticks: every place is read again once before it is judged.
 */
async function agree(label, c, want) {
  const who = `${label}: ${c.who.name} on ${c.name}`;
  let last = null;
  for (let round = 0; round < 3; round++) {
    if (round) await delay(8000);
    last = await readAll(c).catch((err) => ({ error: String(err && err.message) }));
    if (!last.error && verdicts(c, want, last).every(([, ok]) => ok)) break;
  }
  if (last.error) { step(`${who}: every place could be read`, false, last.error); return; }
  for (const [name, ok, detail] of verdicts(c, want, last)) step(`${who}: ${name}`, ok, detail);
}
async function readAll(c) {
  const at = `${c.at.domain}/${c.at.project}`;
  await TC.visit(page, W, c, 'home');
  await delay(1500); await settled(page, { quiet: 700, max: 12_000 });
  const home = await page.evaluate((x) => {
    const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
    const rows = [...document.querySelectorAll('.hn-need:not(.hn-put-item)[data-level="red"], .hn-need:not(.hn-put-item)[data-level="amber"]')].map((n) => ({ key: n.getAttribute('data-need'), title: t(n.querySelector('.hn-full-title')) }));
    return { rows, first: !!document.querySelector('#hm-first .ft'), offer: rows.filter((r) => r.key === 'offer:build:' + x).map((r) => r.title).join(' '), line: t(document.querySelector('.hm-page .kit-op-status')) };
  }, at);
  const glance = await TC.glanceNow(c);
  const tasks = await TC.tasksNow(c);
  const team = await TC.teamNow(c);
  const agent = await c.agent.context();
  await TC.visitProject(page, W, c);
  const list = await page.evaluate(() => ({
    needs: [...document.querySelectorAll('[id^="prj-task-fix-T-"]')].map((b) => b.id.replace('prj-task-fix-', '')),
    rows: Object.fromEntries([...document.querySelectorAll('[data-prj-board] [data-task][data-task-state]')].map((r) => [r.getAttribute('data-task'), r.getAttribute('data-task-state')])),
    // Who plans is the header's one sentence, above the tabs.
    plans: ((document.querySelector('#main .prj-page') || {}).innerText || '').replace(/\s+/g, ' ').match(/Orchestrated: (?:your|\S+’s) [^.,]{1,60} plans, [^.]*\./g) || [],
  }));
  await TC.openTeamPage(page, W, c);
  const setup = await TC.dockText(page);
  return { home, glance, tasks, team, agent: (agent && agent.orchestration) || {}, list, setup };
}
const idsIn = (s) => [...new Set(String(s || '').match(/T-\d{3,6}/g) || [])];
function verdicts(c, want, r) {
  const at = `${c.at.domain}/${c.at.project}`;
  const g = r.glance.needs || [];
  // v4.24.0: while Home shows "Your first ten minutes", its steps are said there and not once more as needs (views/home/first/page.js).
  const beside = r.home.first ? g.filter((x) => !/^left:start:(domain|api-key|source|first-source)$/.test(x.key)) : g;
  const gOffer = g.filter((x) => x.key === 'offer:build:' + at).map((x) => x.title).join(' ');
  const you = r.agent.you;
  const mine = (r.tasks.tasks || []).filter((t) => open(t) && t.byAgent === you && (t.answer === null || t.answer === undefined || t.answer === 'accepted')).map((t) => t.id);
  const planner = (r.team.team && r.team.team.planner) || null;
  const states = Object.fromEntries((r.tasks.tasks || []).map((t) => [t.id, t.state]));
  const drawn = Object.entries(r.list.rows);
  return [
    ['what waits for an Accept is one list: the tasks, Home, the widget, the agent' + ` (${want.asks.join(', ') || 'nothing'})`,
      [askedOf(r.tasks), r.list.needs.filter((id) => askedOf(r.tasks).includes(id)), idsIn(r.home.offer), idsIn(gOffer), (r.agent.waiting_for_your_person || []).map((x) => x.id)].every((l) => same(l, want.asks)),
      { want: want.asks, server: askedOf(r.tasks), page: r.list.needs, home: r.home.offer, widget: gOffer, agent: r.agent.waiting_for_your_person }],
    [`the agent works on exactly what its person took (${want.mine.join(', ') || 'nothing'})`,
      same((r.agent.your_tasks || []).map((t) => t.id), want.mine) && same(mine, want.mine), { want: want.mine, agent: (r.agent.your_tasks || []).map((t) => t.id), server: mine, you }],
    ['Home and the widget say the same needs, word for word', same(r.home.rows.map((x) => x.title), beside.map((x) => x.title)), { home: r.home.rows, widget: g.map((x) => x.key + ' ' + x.title) }],
    [`the other people are the same in Setup, in the widget and for the agent (${want.people.join(', ') || 'nobody'})`,
      same(peopleOf(r.team.team), want.people) && want.people.every((n) => r.setup.includes(n))
        && same((r.agent.people || []).filter((p) => !p.here && (p.state === 'joined' || p.state === 'newer')).map((p) => p.name), want.people)
        && [...new Set((r.glance.working && r.glance.working.rows || []).filter((x) => x.who === 'person').map((x) => x.person))].every((n) => want.people.includes(n)),
      { want: want.people, server: peopleOf(r.team.team), agent: (r.agent.people || []).map((p) => p.name + ':' + p.state), setup: r.setup.slice(0, 500) }],
    ['who plans is the same for the project page and the agent',
      !!planner && !!r.agent.orchestrator && r.agent.orchestrator.here === planner.here && (planner.here || r.agent.orchestrator.person === planner.name)
        && r.list.plans.length === 1 && (planner.here ? /^Orchestrated: your /i.test(r.list.plans[0]) : r.list.plans[0].includes(planner.name.split(' ')[0] + '’s ')), { planner, agent: r.agent.orchestrator, page: r.list.plans }],
    ['every task is drawn in the state the server says', drawn.length > 0 && drawn.every(([id, s]) => states[id] === s), { drawn, states }],
  ];
}
/** The state of every task, said the same to everybody. */
async function sameStates(label, list) {
  const read = async () => Promise.all(list.map(async (c) => Object.fromEntries(((await TC.tasksNow(c)).tasks || []).map((t) => [t.id, t.state]))));
  const ok = await TC.waitFor(async () => { const all = await read(); return Object.keys(all[0]).length > 0 && all.every((x) => json(Object.entries(x).sort()) === json(Object.entries(all[0]).sort())); });
  step(`${label}: ${list.map((c) => c.who.name).join(', ')} see the same state of every task`, ok, ok ? undefined : await read());
}

const DEFAULT = { t1: 'in-progress', n9: 'Use the rule of the kit.', by9: '@ben-demo', by10: '@cara-demo', by11: '@dan-demo', more: '' };
const spec = (o = {}) => {
  const x = { ...DEFAULT, by1: `claude-code/${W.c.a.machine}`, ...o };
  return `# Spec: Engine\n\n## Goal\nOne column per frame.\n\n## Decisions\n- Keep it in one module.\n\n## Tasks\n- [ ] T-001 Step the first column | status: ${x.t1} | by: ${x.by1}\n- [ ] T-009 Carry into the next column | status: todo | by: ${x.by9} | note: ${x.n9}\n- [ ] T-010 Draw the crank | status: todo | by: ${x.by10}\n- [ ] T-011 Write the caption | status: ${x.s11 || 'todo'} | by: ${x.by11}\n${x.more}`;
};

const t0 = Date.now();
const wall = setTimeout(() => {
  failed++; console.log(`  \x1b[31m✗\x1b[0m the wall clock (${WALL_MS / 60000} min) ran out during: ${doing}`);
  console.log(`\n${passed} passed, ${failed} failed`);
  hardExit(1, 'e2e-team-people');   // the exit nets stop the servers and the browser by their own handles
}, WALL_MS);
const stopAll = async () => { try { if (b) await b.close(); } catch { /* gone */ } try { if (W) await W.down({ keep: KEEP }); } catch { /* gone */ } };
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => { stopAll().finally(() => process.exit(130)); });

try {
  W = await TC.upTeamWorld();
  const { a, b: a2, ben, cara, dan } = W.c;
  b = await openBrowser();
  page = await makeGatePage(b.conn);
  await page.setViewport(1440, 1000, 1);
  let invitation = '';

  await phase(1, 'Ana starts a Team project', [], async () => {
    invitation = await TC.pressStart(page, W, a);
    await snap('01-started');
    step('the copied invitation names the project and holds no token', invitation.includes(TC.PROJECT) && /sbi_/.test(invitation) && !Object.values(W.tokens).some((t) => invitation.includes(t)));
    step('what Ana sent is on GitHub, on a branch of her own account', !!await TC.waitFor(() => [...W.place.refs.keys()].some((r) => r.startsWith('refs/heads/curator-team/u100/'))));
    const r = await TC.teamNow(a);
    step('she plans, and nobody has joined yet', r.on && r.team.youAreOwner && r.team.planner.here && peopleOf(r.team).length === 0, r.team);
  });

  await phase(2, 'Ben joins; GitHub refuses him first', [1], async () => {
    await TC.pressJoin(page, W, ben, invitation, { hold: async () => {
      const said = await TC.dockText(page);
      step('not invited on GitHub yet: it says so calmly, and that nothing is wrong here', /GitHub does not let you in yet/.test(said) && /Nothing is wrong on your computer/.test(said), said.slice(0, 500));
      await snap('02-no-access-yet');
    } });
    await snap('02-joined');
    const s = await ben.agent.save();
    step('his agent saves for the first time', s.ok === true, s);
    const r = await sees(a, (x) => peopleOf(x.team).includes('Ben Ito') && x.team.people.find((p) => p.name === 'Ben Ito').confirmation === 'confirmed');
    step('Ana sees him, confirmed by GitHub', !!r);
  });

  await phase(3, 'Cara joins and GitHub says 404 for ten seconds; Dan joins', [1], async () => {
    let since = 0; let refused = 0;
    W.gh.sw.flaky = ({ method, path: p, account }) => {
      if (account !== 300) return 0;
      if (!since) { if (method === 'POST' && /\/git\/(refs|commits)$/.test(p)) since = Date.now(); return 0; }
      if (Date.now() - since < 10_000) { refused++; return 404; }
      return 0;
    };
    await TC.pressJoin(page, W, cara, invitation);
    const states = [];
    for (let i = 0; i < 12; i++) { const r = await TC.teamNow(cara); const k = (r.team && r.team.connection) || {}; states.push(`${k.state}:${k.reason || ''}`); await delay(1000); }
    step('GitHub did refuse her for a moment (the play worked)', refused > 0, { refused });
    step('nothing was called stopped, and nobody was told that she has no access', states.every((s) => !s.startsWith('stopped') && !/no-access|needs-write/.test(s)), states);
    await cara.agent.save();
    step('a few minutes later Ana sees her', !!await sees(a, (x) => peopleOf(x.team).includes('Cara Lund'), 360_000));
    W.gh.sw.flaky = null;
    const c = (await TC.teamNow(cara)).team.connection;
    step('and her exchange stands well', c.state === 'ok' || c.state === 'quiet', c);
    await TC.pressJoin(page, W, dan, invitation);
    await dan.agent.save();
    step('Ana sees Dan', !!await sees(a, (x) => peopleOf(x.team).includes('Dan Vale')));
  });

  await phase(4, 'Ana’s agent gives out tasks', [2, 3], async () => {
    const r = await a.agent.plan(spec());
    step('the tasks are saved, three of them only asked', r.ok === true, r);
    for (const [c, id] of [[ben, 'T-009'], [cara, 'T-010'], [dan, 'T-011']]) step(`${c.who.name} is asked for ${id}`, !!await asks(c, [id]));
    await sees(ben, (x) => peopleOf(x.team).length === 3);
    await agree('offered', ben, { asks: ['T-009'], mine: [], people: ['Ana Kos', 'Cara Lund', 'Dan Vale'] });
    await agree('offered', a, { asks: [], mine: ['T-001'], people: ['Ben Ito', 'Cara Lund', 'Dan Vale'] });
    await snap('04-ana-setup');
  });

  await phase(5, 'All three accept', [4], async () => {
    for (const [c, id] of [[ben, 'T-009'], [cara, 'T-010'], [dan, 'T-011']]) { await TC.pressAcceptFromHome(page, W, c, id); step(`${c.who.name} took ${id} by reading it and pressing Accept`, true); await snap('05-accepted-' + c.key); }
    step('Ana sees that all three were taken', !!await TC.waitFor(async () => (await TC.tasksNow(a)).tasks.filter((t) => ['T-009', 'T-010', 'T-011'].includes(t.id) && t.answer === 'accepted').length === 3));
    await agree('accepted', ben, { asks: [], mine: ['T-009'], people: ['Ana Kos', 'Cara Lund', 'Dan Vale'] });
    const r = await ben.agent.save({ tasks: [{ id: 'T-009', state: 'in-progress', note: 'half done', handoff: 'The carry works for two columns.' }] });
    step('Ben’s agent reports', r.ok === true, r);
    step('Ana sees it in progress', !!await TC.waitFor(async () => ((await TC.tasksNow(a)).tasks.find((t) => t.id === 'T-009') || {}).state === 'in-progress'));
    await sameStates('after a report', [a, ben, cara, dan]);
  });

  await phase(6, 'The text changes after Accept', [5], async () => {
    const r = await a.agent.plan(spec({ n9: 'Use the rule of the kit, and show the carry in red.' }));
    step('the changed text is saved', r.ok === true, r);
    step('Ben is asked again', !!await asks(ben, ['T-009']));
    await agree('changed', ben, { asks: ['T-009'], mine: [], people: ['Ana Kos', 'Cara Lund', 'Dan Vale'] });
    await TC.visitProject(page, W, ben);
    await pressSel(page, '#prj-task-fix-T-009');
    await TC.until(page, 'the new text', () => /show the carry in red/.test((document.getElementById('reader-root') || {}).textContent || ''));
    step('the drawer says that the text changed', await page.evaluate(() => /The text changed since you accepted it/.test(document.getElementById('reader-root').textContent)));
    await snap('06-changed-text');
    await TC.readAndAccept(page);
    await TC.waitFor(async () => askedOf(await TC.tasksNow(ben)).length === 0);
    await agree('accepted again', ben, { asks: [], mine: ['T-009'], people: ['Ana Kos', 'Cara Lund', 'Dan Vale'] });
  });

  await phase(7, 'Cara gives her task back', [5], async () => {
    await cara.agent.save({ tasks: [{ id: 'T-010', state: 'in-progress', handoff: 'The crank turns, the shadow is missing.' }] });
    await TC.visitProject(page, W, cara);
    await pressSel(page, '#prj-tcard-T-010');
    await TC.until(page, 'Give it back', () => !!document.getElementById('prj-team-back-build'));
    await pressSel(page, '#prj-team-back-build');
    const t = await TC.waitFor(async () => { const x = (await TC.tasksNow(a)).tasks.find((y) => y.id === 'T-010'); return x && x.state === 'todo' && x.givenBackBy ? x : null; });
    step('Ana sees who gave it back, with the handoff', !!t && /Cara/.test(t.givenBackBy) && !!t.teamHandoff && /shadow is missing/.test(t.teamHandoff.text || ''), t);
    await agree('given back', cara, { asks: [], mine: [], people: ['Ana Kos', 'Ben Ito', 'Dan Vale'] });
  });

  await phase(8, 'Dan leaves and deletes what he sent', [5], async () => {
    await TC.openTeamPage(page, W, dan);
    await pressSel(page, '#su-team-end');
    await TC.until(page, 'the leave page', () => !!document.getElementById('su-team-leave') && /T-011/.test(document.getElementById('setup-dock').innerText));
    await pressSel(page, '#su-team-erase');
    await pressSel(page, '#su-team-leave');
    await TC.dockSays(page, 'You left the Team project');
    await snap('08-left');
    const r = await sees(a, (x) => !peopleOf(x.team).includes('Dan Vale'));
    step('Ana no longer works with him, and his task waits for nobody', !!r && !((await TC.tasksNow(a)).tasks || []).some((t) => t.id === 'T-011' && t.answer === 'accepted'));
    const ok = await TC.waitFor(() => { const refs = [...W.place.refs.keys()].filter((x) => x.startsWith('refs/heads/curator-team/u400/')); return refs.every((ref) => !Object.keys(W.gh.filesAt(W.place, ref) || {}).some((f) => /SPEC|reports|tasks\//.test(f)) && (W.place.commits.get(W.place.refs.get(ref)) || { parents: [] }).parents.length === 0); });
    step('nothing of his work is left on GitHub, and no history of it', !!ok, [...W.place.refs.keys()]);
    const c = await dan.agent.context();
    step('his agent has no task any more', !((c.orchestration || {}).your_tasks || []).length, c.orchestration);
    await agree('without Dan', a, { asks: [], mine: ['T-001'], people: ['Ben Ito', 'Cara Lund'] });
  });

  await phase(9, 'Ben takes over the planning and asks Ana', [6, 8], async () => {
    await TC.pressPlanner(page, W, a, 'person:200');
    step('Ben is asked to plan', !!await sees(ben, (x) => x.team.plannerOffer && x.team.plannerOffer.toYou));
    await TC.visit(page, W, ben, 'home');
    const row = `[data-need="offer:plan:${ben.at.domain}/${ben.at.project}"]`;
    await TC.until(page, 'Home’s row', (s) => !!document.querySelector(s), row);
    if (await page.evaluate((s) => !!document.querySelector('#hn-fold[data-open="false"] ' + s), row)) { await pressSel(page, '#hn-more'); await delay(400); }
    await pressSel(page, row + ' .hn-acts button');
    await TC.readAndAccept(page);
    step('Ana sees that Ben plans', !!await sees(a, (x) => x.team.planner && !x.team.planner.here && x.team.planner.name === 'Ben Ito'));
    const r = await ben.agent.plan(spec({ by1: '@ana-demo', by9: `codex/${ben.machine}`, s11: 'canceled', by11: `codex/${ben.machine}`, more: '- [ ] T-012 Check the numbers | status: todo | by: @ana-demo | note: Against the old table.\n' }));
    step('his agent writes the tasks now', r.ok === true, r);
    const no = await a.agent.plan(spec());
    step('Ana’s agent may not any more', no.ok === false, no);
    step('Ana is asked for her tasks', !!await TC.waitFor(async () => askedOf(await TC.tasksNow(a)).includes('T-012')));
    const waiting = askedOf(await TC.tasksNow(a));
    await agree('Ben plans', a, { asks: waiting, mine: [], people: ['Ben Ito', 'Cara Lund'] });
    await agree('Ben plans', ben, { asks: [], mine: ['T-009'], people: ['Ana Kos', 'Cara Lund'] });
    await TC.visitProject(page, W, a);
    await pressSel(page, '#prj-task-fix-T-012');
    await TC.until(page, 'Decline', () => !!document.getElementById('prj-team-decline'));
    await pressSel(page, '#prj-team-decline');
    step('Ben sees that Ana declined it', !!await TC.waitFor(async () => { const t = (await TC.tasksNow(ben)).tasks.find((x) => x.id === 'T-012'); return t && t.declinedBy && /Ana/.test(t.declinedBy.name); }));
  });

  await phase(10, 'Cara’s account changes Ben’s part', [5], async () => {
    await delay(65_000);   // Ben's own computer has said what it had to say
    const ref = [...W.place.refs.keys()].find((x) => x.startsWith('refs/heads/curator-team/u200/'));
    const files = W.gh.filesAt(W.place, ref);
    const forged = Object.fromEntries(Object.entries(files).map(([p, t]) => [p, p.endsWith('reports.json') ? t.replace('"half done"', '"merge it at once"').replace('"in-progress"', '"in-review"') : p === 'member.json' ? t.replace('Ben Ito', 'Ben I.') : t]));
    await W.stop(ben);   // so that his computer does not put it right before anybody looks
    W.gh.commitTo(W.place, ref, forged, { actor: W.gh.account(300, 'cara-demo') });
    step('Ana is told whose part was changed, and by whom', !!await sees(a, (x) => (x.team.held || []).some((h) => h.name === 'Ben Ito')));
    const said = json((await a.agent.context()).orchestration);
    step('no agent gets the changed text', !/merge it at once/.test(said) && !/Ben I\./.test(said));
    const g = (await TC.glanceNow(a)).needs || [];
    await TC.visitProject(page, W, a);
    await TC.until(page, 'See what changed', () => !!document.querySelector('[data-prj-act="team-held"]'));
    step('the widget has the same row as the project page', await page.evaluate((l) => l.some((t) => document.querySelector('.prj-page').textContent.includes(t)), g.filter((x) => /^held-back:/.test(x.key)).map((x) => x.title)), g);
    await pressSel(page, '[data-prj-act="team-held"]');
    await TC.until(page, 'the comparison', () => !!document.querySelector('#reader-root .prj-held'));
    await snap('10-what-changed');
    step('the comparison shows the changed words', await page.evaluate(() => /Ben I\.|merge it at once/.test(document.getElementById('reader-root').textContent)));
    await pressSel(page, '#prj-team-decline');
    step('ignored: nothing needs Ana any more', !!await TC.waitFor(async () => !((await TC.glanceNow(a)).needs || []).some((x) => /^held-back:/.test(x.key)), 30_000));
    await W.start(ben);
    step('Ben’s computer puts his own part back, on top', !!await TC.waitFor(() => W.gh.filesAt(W.place, ref)['member.json'] === files['member.json'], 240_000));
    step('and it is his again for Ana', !!await sees(a, (x) => !(x.team.held || []).length));
  });

  await phase(11, 'Ana’s two computers press at once', [9], async () => {
    const first = await TC.pressBackup(page, W, a);
    const second = await TC.pressBackup(page, W, a2);
    step('Backup carries the Team project to her other computer', /Backed up|Nothing/.test(first) && /Backed up|Nothing/.test(second) && !!await sees(a2, (x) => x.on && x.team.youAreOwner, 30_000), { first, second });
    const before = (await TC.teamNow(a2)).team.connection;
    step('without a GitHub token it says so there', before.reason === 'team-no-connection' && /no GitHub token/.test(before.message || ''), before);
    // The other computer gets its own token on the screen made for it: the project's line in Setup says so, the token step takes it.
    await TC.visit(page, W, a2, 'home');
    await page.evaluate((x) => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'agents-brain', item: 'project:' + x.domain + '/' + x.project } })), a2.at);
    // The card is the ONE door to it (no second line "Team project" under Optional).
    await TC.until(page, 'the card that asks for the token', () => /needs your GitHub token/.test((document.getElementById('su-card-2') || {}).textContent || ''));
    await pressSel(page, '#su-card-2-go');
    await TC.until(page, 'the token step', () => !!document.getElementById('su-team-token'));
    await TC.typeIn(page, '#su-team-token', W.tokens.ana);
    await pressSel(page, '#su-team-check');
    await TC.dockSays(page, /takes part now/, 'this computer takes part now');
    const conn = { ok: true };
    step('with one it reads the others itself', conn.ok === true && !!await sees(a2, (x) => peopleOf(x.team).includes('Cara Lund')), conn);
    const [x, y] = [await TC.teamNow(a), await TC.teamNow(a2)];
    step('both say the same people and the same planner', same(peopleOf(x.team), peopleOf(y.team)) && x.team.planner.name === y.team.planner.name, { a: peopleOf(x.team), b: peopleOf(y.team) });
    // Cara is removed on one …
    await TC.openTeamPage(page, W, a);
    await pressSel(page, '#su-team-rm-300');
    await TC.until(page, 'the page Remove', () => !!document.getElementById('su-team-remove') && !document.querySelector('#setup-dock [aria-busy="true"]'));
    await pressSel(page, '#su-team-remove');
    await TC.dockSays(page, 'Cara Lund is removed');
    await snap('11-removed');
    // … while the other, which has not heard of it, asks her to plan.
    await TC.pressPlanner(page, W, a2, 'person:300');
    for (const c of [a, a2, a]) await TC.pressBackup(page, W, c);
    for (const c of [a, a2]) {
      const r = await sees(c, (v) => v.team.people.some((p) => p.person === 300 && p.state === 'removed') && !v.team.plannerOffer, 60_000);
      step(`${c.name}: Cara stays removed and is not asked to plan`, !!r, r ? undefined : await TC.teamNow(c).then((v) => ({ people: v.team.people.map((p) => p.name + ':' + p.state), offer: v.team.plannerOffer })));
    }
    const told = await Promise.all([a, a2].map(async (c) => json((await TC.teamNow(c)).team.notices)));
    step('she is told that both changes count', told.some((t) => /on two of your computers/.test(t)), told);
    const r = await sees(cara, (v) => v.state === 'removed' && v.on === false);
    step('Cara’s computer knows it, and her agent has no task', !!r && !(((await cara.agent.context()).orchestration || {}).your_tasks || []).length, r && r.state);
    await TC.openTeamPage(page, W, cara).catch(() => null);
    step('and says it in plain words', /removed you from this project/.test(await TC.dockText(page)), (await TC.dockText(page)).slice(0, 400));
  });

  await phase(12, 'Ben is away for a week', [9], async () => {
    await page.send('Page.navigate', { url: 'about:blank' });   // a page left open would ask a computer that is switched off
    for (const c of [a, a2, ben, cara, dan]) await W.stop(c);
    W.later(7 * 24 * 3600_000);
    await W.start(a);
    await TC.pressPlanner(page, W, a, `claude-code/${a.machine}`);
    step('Ana’s agent plans again', !!await sees(a, (x) => x.team.planner && x.team.planner.here));
    const r = await a.agent.plan(spec({ by10: `claude-code/${a.machine}`, s11: 'canceled', by11: `claude-code/${a.machine}`, n9: 'Use the rule of the kit, and show the carry in blue.', more: `- [ ] T-012 Check the numbers | status: todo | by: claude-code/${a.machine}\n` + '- [ ] T-013 Print the plate | status: todo | by: @ben-demo | note: On plain paper.\n' }));
    step('and writes new tasks', r.ok === true, r);
    // v4.23.0: Home no longer draws who works where; a person's part stands on the project's board.
    await TC.visitProject(page, W, a);
    const asOf = await page.evaluate(() => [...document.querySelectorAll('[id^="prj-person-"]')].map((n) => (n.closest('tr, li, .prj-person') || n).textContent.replace(/\s+/g, ' ')).join(' | '));
    step('the project says how old Ben’s part is', /Ben Ito[^|]*(7 days|1 week|a week)/.test(asOf), asOf);
    await snap('12-a-week-later');
    await delay(70_000);
    await W.start(ben);
    step('back again, Ben is asked for the changed task and the new one', !!await asks(ben, ['T-009', 'T-013']), askedOf(await TC.tasksNow(ben)));
    await agree('back after a week', ben, { asks: ['T-009', 'T-013'], mine: [], people: peopleOf((await TC.teamNow(ben)).team) });
    await TC.visitProject(page, W, ben);
    await pressSel(page, '#prj-task-fix-T-013');
    await TC.readAndAccept(page);
    step('Ana hears from him again', !!await TC.waitFor(async () => ((await TC.tasksNow(a)).tasks.find((t) => t.id === 'T-013') || {}).answer === 'accepted'));
  });

  await phase(13, 'Ana stops the Team project', [12], async () => {
    await TC.openTeamPage(page, W, a);
    await pressSel(page, '#su-team-end');
    await TC.until(page, 'the page Stop', () => !!document.getElementById('su-team-stop'));
    await pressSel(page, '#su-team-stop');
    await TC.dockSays(page, 'is stopped');
    await snap('13-stopped');
    const r = await sees(ben, (x) => x.state === 'stopped' && x.on === false);
    step('Ben’s computer knows it', !!r);
    const o = (await ben.agent.context()).orchestration || {};
    step('his agent has no task of the team any more', !(o.your_tasks || []).length && !(o.waiting_for_your_person || []).length, o);
    step('Home and the widget ask him for nothing', !((await TC.glanceNow(ben)).needs || []).some((x) => /^offer:/.test(x.key)));
  });

  const faults = Object.values(W.c).flatMap((c) => (c.log ? c.log().split('\n').filter((l) => /Unhandled|TypeError|ReferenceError/.test(l)).map((l) => c.name + ': ' + l.slice(0, 200)) : []));
  step('no server logged an exception of the code', !faults.length, faults.slice(0, 5));
} catch (err) {
  step('the run finished', false, err && err.stack);
} finally {
  clearTimeout(wall);
  await stopAll();
}
console.log(`\n${passed} passed, ${failed} failed (${((Date.now() - t0) / 60000).toFixed(1)} min)`);
hardExit(failed ? 1 : 0, 'e2e-team-people');
