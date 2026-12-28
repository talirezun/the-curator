#!/usr/bin/env node
/**
 * test-cloud-start-pages.js: a brain and a project that were started from Claude or ChatGPT, on their own pages (order F4).
 *
 *   §1  what the server says: the plan of a project, and whether they may read the brain
 *   §2  the project: a plan to read, a plan that can start, a plan that cannot yet
 *   §3  the brain: "Started from"
 *   §4  a damaged plan: no advice that would be refused
 *
 * The plan is made by the app's own parts and read over the app's own routes. The browser half: e2e-cloud-start.mjs. Offline, invented data.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { S, openWorld, serve } from './test-helpers/cloud-home-world.mjs';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log; console.error = console.warn = () => {};
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
const M = await import('../src/public/next/views/projects/model.js'), P = await import('../src/public/next/views/projects/page.js'), DM = await import('../src/public/next/views/domain/model.js'), DP = await import('../src/public/next/views/domain/page.js');
if (typeof M.cloudPlanModel !== 'function') { ok(false, 'views/projects/model.js knows a plan from Claude & ChatGPT (cloudPlanModel)'); done(); }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

log('\n§1 the server');
{
  const w = await openWorld(removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-f4-')))); await w.own('flower-shop', 'Flower shop', 'web-shop');
  const W = await import('../src/brain/working-state.js'), CC = await import('../src/brain/cloud-config.js');
  let srv = await serve(w); const plan = async (d = 'wedding-season', p = d) => (await srv.call('GET', `/memory/${d}/${p}?open=newest`)).cloudPlan, brain = async (d) => (await srv.call('GET', '/domains/stats')).domains.find((x) => x.slug === d);
  ok(await plan('flower-shop') === undefined && !('fromCloud' in await brain('flower-shop')), 'who does not use it: neither field is there');
  w.settings(); await w.add(S.start()); await w.press(); w.key();
  const u = await plan(); ok(u && u.state === 'unread' && u.app === 'Claude' && u.tasks === 3 && eq(u.apps, ['Claude', 'ChatGPT']), 'unread: who wrote it, how many tasks, for whom', u);
  await w.add(['start_project', { project: 'Kiln', brief: '# Kiln\n\n- T-001 | Bricks | chatgpt | needs:\n' }, { app: 'chatgpt', brain: 'cafebabe', project: 'kiln', ago: 1000 }]); await w.press(); ok((await plan()).app === 'Claude' && (await plan('kiln')).app === 'ChatGPT', 'two such brains: each says its own app', [await plan(), await plan('kiln')]);
  ok(eq((await brain('wedding-season')).fromCloud, { reads: true }) && eq((await srv.call('GET', '/domains/wedding-season/stats')).fromCloud, { reads: true }) && !('fromCloud' in await brain('flower-shop')), 'the brain: started there, and ticked; his own is not marked', (await brain('wedding-season')).fromCloud);
  CC.setCloudDomains([]); ok(eq((await brain('wedding-season')).fromCloud, { reads: false }), 'not ticked: they cannot read it');
  w.settings({ on: false, domains: ['wedding-season'] }); ok(eq((await brain('wedding-season')).fromCloud, { reads: false }), 'switched off: neither, also when it is ticked'); w.settings({ domains: ['wedding-season'] });
  w.write('.curator/cloud/abcdef01.json', '{"cut'); const c = (await brain('wedding-season')).fromCloud; ok(c && [true, null].includes(c.reads), 'a settings file that cannot be read: never “they cannot”', c); rmSync(w.at('.curator/cloud/abcdef01.json'));
  await W.createProject('wedding-season', 'invitations', {}); ok(await plan('wedding-season', 'invitations') === undefined, 'another project of the same brain has no plan');
  const p = (await srv.call('GET', '/cloud-saves')).plans.find((x) => x.domain === 'wedding-season'); await srv.call('POST', '/cloud-saves/plan-read', { domain: p.domain, sha: p.sha, briefSha: p.briefSha });
  const r = await plan(); ok(r && r.state === 'read' && r.app === 'Claude' && r.tasks === 3 && eq(r.apps, ['Claude', 'ChatGPT']), 'read: it is the brief now', r);
  const F = await import('../src/brain/files.js'); await F.renameDomain('wedding-season', 'summer-weddings', 'Summer weddings'); ok((await plan('summer-weddings'))?.state === 'read', 'also after the brain was renamed', await plan('summer-weddings')); await F.renameDomain('summer-weddings', 'wedding-season', 'Wedding season');
  const T = '# Mine\n\n- T-001 | Prices | claude | needs:\n', by = (harness) => ({ replace: true, authoredBy: { kind: 'agent', harness, instructedBy: 'user' } });
  await W.saveProjectBriefText('wedding-season', 'wedding-season', T, by('Claude Code')); ok(await plan() === undefined, 'an agent on this computer wrote the brief: not theirs', await plan());
  await W.saveProjectBriefText('wedding-season', 'invitations', T, by('Claude')); ok(await plan('wedding-season', 'invitations') === undefined, 'nor that of another project of the brain');
  await W.saveProjectBriefText('flower-shop', 'flower-shop', T, by('Claude')); ok(await plan('flower-shop') === undefined, 'nor in a brain in which they never planned, whatever the agent is called', await plan('flower-shop'));
  await W.saveProjectBriefText('wedding-season', 'wedding-season', T, { replace: true, authoredBy: { kind: 'human' } }); ok(await plan() === undefined, 'he wrote it himself: his');
  await w.add(['save_project_brief', { domain: 'wedding-season', project: 'wedding-season', text: '# Later\n\nNo tasks yet: `- T-001` comes.\n' }, { app: 'chatgpt', ago: 1000 }]); await w.press(); const n = await plan();
  ok(n && n.state === 'unread' && n.app === 'ChatGPT' && n.tasks === 0, 'a later one, without tasks', n);
  rmSync(w.at('.curator/cloud-saves'), { recursive: true }); const g = await plan(); ok(g && g.state === 'unread' && g.app === null, 'its record is gone: the plan is still said, the app is not known', g);
  srv.stop();
}

log('\n§2 the project');
const TARGET = { section: 'orchestrate' }, U = { state: 'unread', app: 'Claude', tasks: 3, apps: ['Claude', 'ChatGPT'] }, R = { ...U, state: 'read' }, OK = { on: false, eligible: true, agents: [{}, {}] };
const m = (p, t = OK) => M.cloudPlanModel(p, t, TARGET), need = (p, t) => m(p, t).need;
ok(eq(m(null), { need: null, note: '' }) && eq(m(undefined, null), { need: null, note: '' }), 'no plan from there: nothing');
{ const n = need(U, null); ok(n.reason === 'A plan came in from Claude' && n.detail === '3 tasks. Until you have read it, agents see it as unread.' && n.fix.label === 'Look' && n.icon === 'phone', 'unread, also before anything else is known', n); }
ok(need({ ...U, app: null }).reason === 'A plan came in from Claude & ChatGPT', 'the app is not known'); ok(need({ ...U, tasks: 0 }).detail === 'Until you have read it, agents see it as unread.' && /^1 task\. /.test(need({ ...U, tasks: 1 }).detail), 'never “0 tasks”; one task');
{ const n = need(R); ok(n.reason === 'Its plan can start' && n.detail === '3 tasks, for Claude and ChatGPT' && n.fix.label === 'Orchestrate it' && JSON.parse(n.fix.attrs['data-setup-door']).section === 'orchestrate', 'read, and two agents worked here: it can start, by the door that is there', n); }
{ const x = m(R, { on: false, eligible: false, agents: [] }); ok(x.need === null && /3 tasks/.test(x.note) && /two agents/.test(x.note), 'FEWER THAN TWO AGENTS: no button that leads to a “no”; said under the steps', x); }
ok(eq(m(R, { on: true, eligible: true }), { need: null, note: '' }) && eq(m(R, null), { need: null, note: '' }) && eq(m({ ...R, tasks: 0 }), { need: null, note: '' }), 'orchestrated, or not known yet, or no tasks: nothing');
{
  const steps = { steps: [{ label: 'Connect an agent harness', state: 'now', sub: '' }], actions: [{ label: 'Fix in Setup', attrs: { 'data-setup-door': '{"section":"connect"}' } }], note: '' };
  const page = (o) => P.projectPage({ title: 'wedding-season', domain: 'wedding-season', project: 'wedding-season', sentence: '', needs: [], red: [], notices: [], foot: {}, rail: steps, ...o });
  const a = page({ needs: [need(U)], rail: { ...steps, away: true } }); ok(!/Three steps|Fix in Setup/.test(a) && /A plan came in from Claude/.test(a) && /Setup for this project/.test(a) && !/Continue/.test(a) && (a.match(/btn-primary/g) || []).length === 1 && /btn-primary[^>]*><span>Look/.test(a), 'the plan comes first and alone; Setup for this project stays; one primary');
  const red = [{ id: 'red:x', icon: 'harness', reason: 'Codex can’t connect', fix: { label: 'Fix in Setup', attrs: { 'data-setup-door': '{"section":"connect"}' } } }];
  const b = page({ needs: [need(U)], red, rail: { ...steps, away: true } }); ok((b.match(/btn-primary/g) || []).length === 1 && /btn-primary[^>]*><span>Fix in Setup/.test(b), 'an agent that can’t work comes before it: still one primary');
  ok(/Three steps/.test(page({})) && /Three steps/.test(page({ rail: { ...steps, note: 'Its plan has 3 tasks.' } })), 'without a row the steps stay, as today');
  const bad = '<img src=x>', h = page({ needs: [need({ ...U, app: bad })], rail: { ...steps, away: true } }) + page({ needs: [need({ ...R, apps: [bad, 'x'] })], rail: null, last: null }); ok(!/<img/.test(h) && (h.match(/&lt;img/g) || []).length >= 2, 'the names of apps are text');
}

log('\n§3 the brain');
{
  const line = (o) => DP.goesToLine(DM.goesToModel({ brains: [], projects: 1, ...o })), words = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  ok(words(line({ cloud: { reads: true } })) === 'Goes to 1 project › Started from Claude & ChatGPT · they can read it ›', 'where it goes, and where it comes from', words(line({ cloud: { reads: true } })));
  ok(/they cannot read it/.test(line({ cloud: { reads: false } })) && /Claude &amp; ChatGPT<\/span>/.test(line({ cloud: { reads: null } })) && !/read it/.test(line({ cloud: { reads: null } })), 'not ticked; not known: no claim');
  const alone = words(line({ projects: 0, cloud: { reads: true } })); ok(/^Started from Claude & ChatGPT/.test(alone) && (alone.match(/Started from/g) || []).length === 1 && !/Goes to/.test(line({ projects: 0, cloud: { reads: true } })), 'without a project it does not “go to” anywhere', alone);
  const door = JSON.parse((/data-setup-door="([^"]+)"/.exec(line({ cloud: { reads: true } })) || [, '{}'])[1].replace(/&quot;/g, '"')); ok(eq([door.section, door.item], ['connect', 'phone']), 'its press opens the list in Setup', door);
  ok(line({}) === line({ cloud: null }) && !/Started/.test(line({ readonly: true, from: { id: 'a', name: 'Team' }, cloud: { reads: true } })), 'any other brain, and a copy of a Shared Brain: as today');
}

log('\n§4 a damaged plan');
{
  const { planReader } = await import('../src/public/next/views/projects/plan-view.js'), { REFUSAL_WORDS } = await import('../src/public/next/shared/words.js');
  const t = planReader({ ok: true, on: true, present: true, error: 'no-head', text: 'x' }).body, a = REFUSAL_WORDS['spec-unreadable']({}).act;
  for (const [x, name] of [[t, 'the reader of the plan'], [a, 'the refusal']]) ok(!/write (?:it|them) again/.test(x) && /from your backup/.test(x), `${name}: put a good copy back; no agent can write over it`, x);
}
done();
